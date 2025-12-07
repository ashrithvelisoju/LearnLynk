import { NextResponse } from 'next/server';
import { MongoClient } from 'mongodb';
import { v4 as uuidv4 } from 'uuid';

const MONGO_URL = process.env.MONGO_URL || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'learnlynk';

let cachedClient = null;
let cachedDb = null;

async function connectToDatabase() {
  if (cachedClient && cachedDb) {
    return { client: cachedClient, db: cachedDb };
  }
  const client = new MongoClient(MONGO_URL);
  await client.connect();
  const db = client.db(DB_NAME);
  cachedClient = client;
  cachedDb = db;
  return { client, db };
}

// Helper to add CORS headers
function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

// Valid task types
const VALID_TASK_TYPES = ['call', 'email', 'review'];
const VALID_TASK_STATUS = ['pending', 'in_progress', 'completed', 'cancelled'];

// UUID validation
function isValidUUID(str) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
}

// Seed demo data if empty
async function seedDemoData(db) {
  const tasksCollection = db.collection('tasks');
  const count = await tasksCollection.countDocuments();
  
  if (count === 0) {
    const tenantId = uuidv4();
    const userId = uuidv4();
    const leadId = uuidv4();
    
    // Create a lead
    await db.collection('leads').insertOne({
      id: leadId,
      tenant_id: tenantId,
      owner_id: userId,
      name: 'John Smith',
      email: 'john.smith@example.com',
      phone: '+1-555-0123',
      stage: 'qualified',
      created_at: new Date(),
      updated_at: new Date(),
    });
    
    // Create applications
    const appIds = [];
    for (let i = 0; i < 3; i++) {
      const appId = uuidv4();
      appIds.push(appId);
      await db.collection('applications').insertOne({
        id: appId,
        tenant_id: tenantId,
        lead_id: leadId,
        status: ['pending', 'submitted', 'under_review'][i],
        payment_status: 'unpaid',
        created_at: new Date(),
        updated_at: new Date(),
      });
    }
    
    // Create tasks due today
    const today = new Date();
    const tasks = [
      { type: 'call', status: 'pending', hours: 9 },
      { type: 'email', status: 'pending', hours: 11 },
      { type: 'review', status: 'in_progress', hours: 14 },
      { type: 'call', status: 'pending', hours: 16 },
      { type: 'email', status: 'pending', hours: 17 },
    ];
    
    for (let i = 0; i < tasks.length; i++) {
      const dueAt = new Date(today.getFullYear(), today.getMonth(), today.getDate(), tasks[i].hours, 0, 0);
      await tasksCollection.insertOne({
        id: uuidv4(),
        tenant_id: tenantId,
        application_id: appIds[i % appIds.length],
        assignee_id: userId,
        type: tasks[i].type,
        status: tasks[i].status,
        due_at: dueAt,
        created_at: new Date(),
        updated_at: new Date(),
      });
    }
    
    console.log('Demo data seeded successfully');
  }
}

// Handle OPTIONS for CORS
export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders() });
}

export async function GET(request, { params }) {
  const { db } = await connectToDatabase();
  await seedDemoData(db);
  
  const pathArray = params?.path || [];
  const path = '/' + pathArray.join('/');
  
  try {
    // GET /api/health
    if (path === '/health' || path === '/') {
      return NextResponse.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'LearnLynk API',
      }, { headers: corsHeaders() });
    }
    
    // GET /api/tasks/today - Fetch tasks due today
    if (path === '/tasks/today') {
      const today = new Date();
      const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);
      
      const tasks = await db.collection('tasks')
        .find({
          due_at: { $gte: startOfDay, $lte: endOfDay },
          status: { $ne: 'completed' },
        })
        .sort({ due_at: 1 })
        .toArray();
      
      // Map to remove MongoDB _id
      const mappedTasks = tasks.map(({ _id, ...task }) => task);
      
      return NextResponse.json(mappedTasks, { headers: corsHeaders() });
    }
    
    // GET /api/tasks - Fetch all tasks
    if (path === '/tasks') {
      const url = new URL(request.url);
      const status = url.searchParams.get('status');
      const type = url.searchParams.get('type');
      
      const query = {};
      if (status) query.status = status;
      if (type) query.type = type;
      
      const tasks = await db.collection('tasks')
        .find(query)
        .sort({ due_at: 1 })
        .toArray();
      
      const mappedTasks = tasks.map(({ _id, ...task }) => task);
      
      return NextResponse.json(mappedTasks, { headers: corsHeaders() });
    }
    
    // GET /api/leads
    if (path === '/leads') {
      const leads = await db.collection('leads').find({}).toArray();
      const mappedLeads = leads.map(({ _id, ...lead }) => lead);
      return NextResponse.json(mappedLeads, { headers: corsHeaders() });
    }
    
    // GET /api/applications
    if (path === '/applications') {
      const applications = await db.collection('applications').find({}).toArray();
      const mappedApps = applications.map(({ _id, ...app }) => app);
      return NextResponse.json(mappedApps, { headers: corsHeaders() });
    }
    
    return NextResponse.json({ error: 'Not found' }, { status: 404, headers: corsHeaders() });
    
  } catch (error) {
    console.error('GET error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers: corsHeaders() });
  }
}

export async function POST(request, { params }) {
  const { db } = await connectToDatabase();
  
  const pathArray = params?.path || [];
  const path = '/' + pathArray.join('/');
  
  try {
    // POST /api/tasks - Create task (simulating Edge Function)
    if (path === '/tasks') {
      const body = await request.json();
      const errors = [];
      
      // Validate application_id
      if (!body.application_id) {
        errors.push('application_id is required');
      } else if (!isValidUUID(body.application_id)) {
        errors.push('application_id must be a valid UUID');
      }
      
      // Validate task_type
      if (!body.task_type) {
        errors.push('task_type is required');
      } else if (!VALID_TASK_TYPES.includes(body.task_type)) {
        errors.push(`task_type must be one of: ${VALID_TASK_TYPES.join(', ')}`);
      }
      
      // Validate due_at
      if (!body.due_at) {
        errors.push('due_at is required');
      } else {
        const dueDate = new Date(body.due_at);
        if (isNaN(dueDate.getTime())) {
          errors.push('due_at must be a valid ISO 8601 timestamp');
        } else if (dueDate <= new Date()) {
          errors.push('due_at must be a future timestamp');
        }
      }
      
      if (errors.length > 0) {
        return NextResponse.json({
          success: false,
          error: 'Validation failed',
          details: errors,
        }, { status: 400, headers: corsHeaders() });
      }
      
      // Verify application exists
      const application = await db.collection('applications').findOne({ id: body.application_id });
      if (!application) {
        return NextResponse.json({
          success: false,
          error: 'Application not found',
        }, { status: 400, headers: corsHeaders() });
      }
      
      // Create task
      const taskId = uuidv4();
      const task = {
        id: taskId,
        tenant_id: application.tenant_id,
        application_id: body.application_id,
        type: body.task_type,
        status: 'pending',
        due_at: new Date(body.due_at),
        created_at: new Date(),
        updated_at: new Date(),
      };
      
      await db.collection('tasks').insertOne(task);
      
      return NextResponse.json({
        success: true,
        task_id: taskId,
      }, { status: 201, headers: corsHeaders() });
    }
    
    // POST /api/tasks/:id/complete - Mark task complete
    if (path.match(/^\/tasks\/[^/]+\/complete$/)) {
      const taskId = pathArray[1];
      
      const result = await db.collection('tasks').updateOne(
        { id: taskId },
        {
          $set: {
            status: 'completed',
            completed_at: new Date(),
            updated_at: new Date(),
          },
        }
      );
      
      if (result.matchedCount === 0) {
        return NextResponse.json({ error: 'Task not found' }, { status: 404, headers: corsHeaders() });
      }
      
      return NextResponse.json({ success: true }, { headers: corsHeaders() });
    }
    
    // POST /api/seed - Re-seed demo data
    if (path === '/seed') {
      await db.collection('tasks').deleteMany({});
      await db.collection('applications').deleteMany({});
      await db.collection('leads').deleteMany({});
      await seedDemoData(db);
      return NextResponse.json({ success: true, message: 'Demo data re-seeded' }, { headers: corsHeaders() });
    }
    
    return NextResponse.json({ error: 'Not found' }, { status: 404, headers: corsHeaders() });
    
  } catch (error) {
    console.error('POST error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers: corsHeaders() });
  }
}

export async function PUT(request, { params }) {
  const { db } = await connectToDatabase();
  
  const pathArray = params?.path || [];
  const path = '/' + pathArray.join('/');
  
  try {
    // PUT /api/tasks/:id - Update task status
    if (path.match(/^\/tasks\/[^/]+$/)) {
      const taskId = pathArray[1];
      const body = await request.json();
      
      const updateFields = { updated_at: new Date() };
      
      if (body.status) {
        if (!VALID_TASK_STATUS.includes(body.status)) {
          return NextResponse.json({
            error: `status must be one of: ${VALID_TASK_STATUS.join(', ')}`,
          }, { status: 400, headers: corsHeaders() });
        }
        updateFields.status = body.status;
        if (body.status === 'completed') {
          updateFields.completed_at = new Date();
        }
      }
      
      const result = await db.collection('tasks').updateOne(
        { id: taskId },
        { $set: updateFields }
      );
      
      if (result.matchedCount === 0) {
        return NextResponse.json({ error: 'Task not found' }, { status: 404, headers: corsHeaders() });
      }
      
      const updatedTask = await db.collection('tasks').findOne({ id: taskId });
      const { _id, ...task } = updatedTask;
      
      return NextResponse.json(task, { headers: corsHeaders() });
    }
    
    return NextResponse.json({ error: 'Not found' }, { status: 404, headers: corsHeaders() });
    
  } catch (error) {
    console.error('PUT error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500, headers: corsHeaders() });
  }
}
