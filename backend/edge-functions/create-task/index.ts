// LearnLynk Edge Function: create-task
// File: backend/edge-functions/create-task/index.ts
// Description: POST endpoint to create a new task with validation

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// CORS headers for cross-origin requests
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Valid task types
const VALID_TASK_TYPES = ['call', 'email', 'review'] as const
type TaskType = typeof VALID_TASK_TYPES[number]

// Request body interface
interface CreateTaskRequest {
  application_id: string
  task_type: TaskType
  due_at: string
}

// Response interfaces
interface SuccessResponse {
  success: true
  task_id: string
}

interface ErrorResponse {
  success: false
  error: string
  details?: string[]
}

// UUID validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/**
 * Validates if a string is a valid UUID
 */
function isValidUUID(str: string): boolean {
  return UUID_REGEX.test(str)
}

/**
 * Validates if a string is a valid ISO 8601 timestamp
 */
function isValidTimestamp(str: string): boolean {
  const date = new Date(str)
  return !isNaN(date.getTime())
}

/**
 * Validates if a timestamp is in the future
 */
function isFutureTimestamp(str: string): boolean {
  const date = new Date(str)
  const now = new Date()
  return date > now
}

/**
 * Validates if a task type is valid
 */
function isValidTaskType(type: string): type is TaskType {
  return VALID_TASK_TYPES.includes(type as TaskType)
}

/**
 * Validates the request body and returns validation errors
 */
function validateRequest(body: Partial<CreateTaskRequest>): string[] {
  const errors: string[] = []

  // Validate application_id
  if (!body.application_id) {
    errors.push('application_id is required')
  } else if (typeof body.application_id !== 'string') {
    errors.push('application_id must be a string')
  } else if (!isValidUUID(body.application_id)) {
    errors.push('application_id must be a valid UUID')
  }

  // Validate task_type
  if (!body.task_type) {
    errors.push('task_type is required')
  } else if (typeof body.task_type !== 'string') {
    errors.push('task_type must be a string')
  } else if (!isValidTaskType(body.task_type)) {
    errors.push(`task_type must be one of: ${VALID_TASK_TYPES.join(', ')}`)
  }

  // Validate due_at
  if (!body.due_at) {
    errors.push('due_at is required')
  } else if (typeof body.due_at !== 'string') {
    errors.push('due_at must be a string')
  } else if (!isValidTimestamp(body.due_at)) {
    errors.push('due_at must be a valid ISO 8601 timestamp')
  } else if (!isFutureTimestamp(body.due_at)) {
    errors.push('due_at must be a future timestamp')
  }

  return errors
}

serve(async (req: Request) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // Only allow POST requests
  if (req.method !== 'POST') {
    const errorResponse: ErrorResponse = {
      success: false,
      error: 'Method not allowed. Use POST.',
    }
    return new Response(JSON.stringify(errorResponse), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    // Parse request body
    let body: Partial<CreateTaskRequest>
    try {
      body = await req.json()
    } catch {
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Invalid JSON in request body',
      }
      return new Response(JSON.stringify(errorResponse), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Validate request
    const validationErrors = validateRequest(body)
    if (validationErrors.length > 0) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Validation failed',
        details: validationErrors,
      }
      return new Response(JSON.stringify(errorResponse), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Create Supabase client with service role key
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Verify application exists
    const { data: application, error: appError } = await supabase
      .from('applications')
      .select('id, tenant_id')
      .eq('id', body.application_id)
      .single()

    if (appError || !application) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Application not found',
      }
      return new Response(JSON.stringify(errorResponse), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Insert the task
    const { data: task, error: insertError } = await supabase
      .from('tasks')
      .insert({
        application_id: body.application_id,
        tenant_id: application.tenant_id,
        type: body.task_type,
        due_at: body.due_at,
        status: 'pending',
      })
      .select('id')
      .single()

    if (insertError) {
      console.error('Insert error:', insertError)
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Failed to create task',
        details: [insertError.message],
      }
      return new Response(JSON.stringify(errorResponse), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Return success response
    const successResponse: SuccessResponse = {
      success: true,
      task_id: task.id,
    }

    return new Response(JSON.stringify(successResponse), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    console.error('Unexpected error:', error)
    const errorResponse: ErrorResponse = {
      success: false,
      error: 'Internal server error',
    }
    return new Response(JSON.stringify(errorResponse), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
