-- LearnLynk Row-Level Security Policies
-- File: backend/rls_policies.sql
-- Description: Implements RLS for multi-tenant access control

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function to get current user ID from JWT
CREATE OR REPLACE FUNCTION auth.user_id()
RETURNS UUID AS $$
    SELECT NULLIF(current_setting('request.jwt.claims', true)::json->>'user_id', '')::UUID;
$$ LANGUAGE SQL STABLE;

-- Function to get current user's role from JWT
CREATE OR REPLACE FUNCTION auth.user_role()
RETURNS TEXT AS $$
    SELECT NULLIF(current_setting('request.jwt.claims', true)::json->>'role', '');
$$ LANGUAGE SQL STABLE;

-- Function to get current user's tenant_id from JWT
CREATE OR REPLACE FUNCTION auth.tenant_id()
RETURNS UUID AS $$
    SELECT NULLIF(current_setting('request.jwt.claims', true)::json->>'tenant_id', '')::UUID;
$$ LANGUAGE SQL STABLE;

-- Function to check if user belongs to a specific team
CREATE OR REPLACE FUNCTION auth.user_in_team(target_team_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM user_teams
        WHERE user_id = auth.user_id()
        AND team_id = target_team_id
    );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Function to get all team IDs the current user belongs to
CREATE OR REPLACE FUNCTION auth.user_team_ids()
RETURNS SETOF UUID AS $$
    SELECT team_id FROM user_teams WHERE user_id = auth.user_id();
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- ============================================
-- ENABLE RLS ON LEADS TABLE
-- ============================================

ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

-- Force RLS for table owner as well
ALTER TABLE leads FORCE ROW LEVEL SECURITY;

-- ============================================
-- SELECT POLICY FOR LEADS
-- ============================================
-- Counselors can see:
--   - Leads they own, OR
--   - Leads assigned to any team they belong to
-- Admins can see all leads belonging to their tenant

CREATE POLICY leads_select_policy ON leads
    FOR SELECT
    USING (
        -- Must be in same tenant
        tenant_id = auth.tenant_id()
        AND (
            -- CASE 1: User is Admin - can see all tenant leads
            auth.user_role() = 'admin'
            OR
            -- CASE 2: User is Counselor/Team Lead
            (
                auth.user_role() IN ('counselor', 'team_lead')
                AND (
                    -- Lead is owned by the user
                    owner_id = auth.user_id()
                    OR
                    -- Lead is assigned to a team the user belongs to
                    team_id IN (SELECT auth.user_team_ids())
                )
            )
        )
    );

-- ============================================
-- INSERT POLICY FOR LEADS
-- ============================================
-- Counselors and Admins can add leads under their tenant

CREATE POLICY leads_insert_policy ON leads
    FOR INSERT
    WITH CHECK (
        -- Must be in same tenant
        tenant_id = auth.tenant_id()
        AND
        -- User must be counselor, team_lead, or admin
        auth.user_role() IN ('counselor', 'team_lead', 'admin')
    );

-- ============================================
-- UPDATE POLICY FOR LEADS
-- ============================================
-- Counselors can update leads they own
-- Admins can update any lead in their tenant

CREATE POLICY leads_update_policy ON leads
    FOR UPDATE
    USING (
        tenant_id = auth.tenant_id()
        AND (
            auth.user_role() = 'admin'
            OR owner_id = auth.user_id()
        )
    )
    WITH CHECK (
        tenant_id = auth.tenant_id()
    );

-- ============================================
-- DELETE POLICY FOR LEADS
-- ============================================
-- Only Admins can delete leads

CREATE POLICY leads_delete_policy ON leads
    FOR DELETE
    USING (
        tenant_id = auth.tenant_id()
        AND auth.user_role() = 'admin'
    );

-- ============================================
-- RLS FOR APPLICATIONS TABLE
-- ============================================

ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE applications FORCE ROW LEVEL SECURITY;

-- Applications follow the same visibility as their parent lead
CREATE POLICY applications_select_policy ON applications
    FOR SELECT
    USING (
        tenant_id = auth.tenant_id()
        AND (
            auth.user_role() = 'admin'
            OR
            lead_id IN (
                SELECT id FROM leads
                WHERE owner_id = auth.user_id()
                   OR team_id IN (SELECT auth.user_team_ids())
            )
        )
    );

CREATE POLICY applications_insert_policy ON applications
    FOR INSERT
    WITH CHECK (
        tenant_id = auth.tenant_id()
        AND auth.user_role() IN ('counselor', 'team_lead', 'admin')
    );

-- ============================================
-- RLS FOR TASKS TABLE
-- ============================================

ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks FORCE ROW LEVEL SECURITY;

-- Users can see tasks assigned to them or related to their applications
CREATE POLICY tasks_select_policy ON tasks
    FOR SELECT
    USING (
        tenant_id = auth.tenant_id()
        AND (
            auth.user_role() = 'admin'
            OR assignee_id = auth.user_id()
            OR application_id IN (
                SELECT a.id FROM applications a
                JOIN leads l ON a.lead_id = l.id
                WHERE l.owner_id = auth.user_id()
                   OR l.team_id IN (SELECT auth.user_team_ids())
            )
        )
    );

CREATE POLICY tasks_insert_policy ON tasks
    FOR INSERT
    WITH CHECK (
        tenant_id = auth.tenant_id()
        AND auth.user_role() IN ('counselor', 'team_lead', 'admin')
    );

CREATE POLICY tasks_update_policy ON tasks
    FOR UPDATE
    USING (
        tenant_id = auth.tenant_id()
        AND (
            auth.user_role() = 'admin'
            OR assignee_id = auth.user_id()
        )
    );
