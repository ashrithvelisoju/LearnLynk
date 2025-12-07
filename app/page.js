'use client';

import { useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CheckCircle2, Phone, Mail, FileSearch, RefreshCw, Clock, AlertCircle, Calendar, Users, FileText, ListTodo } from 'lucide-react';

export default function TodayDashboard() {
  const [tasks, setTasks] = useState([]);
  const [leads, setLeads] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);

  // Task type icons
  const taskIcons = {
    call: <Phone className="h-4 w-4" />,
    email: <Mail className="h-4 w-4" />,
    review: <FileSearch className="h-4 w-4" />,
  };

  // Task type colors
  const taskColors = {
    call: 'bg-blue-100 text-blue-800 border-blue-200',
    email: 'bg-green-100 text-green-800 border-green-200',
    review: 'bg-purple-100 text-purple-800 border-purple-200',
  };

  // Status colors
  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-800',
    in_progress: 'bg-orange-100 text-orange-800',
    completed: 'bg-green-100 text-green-800',
    cancelled: 'bg-gray-100 text-gray-800',
  };

  // Fetch all data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [tasksRes, leadsRes, appsRes] = await Promise.all([
        fetch('/api/tasks/today'),
        fetch('/api/leads'),
        fetch('/api/applications'),
      ]);

      if (!tasksRes.ok || !leadsRes.ok || !appsRes.ok) {
        throw new Error('Failed to fetch data');
      }

      const [tasksData, leadsData, appsData] = await Promise.all([
        tasksRes.json(),
        leadsRes.json(),
        appsRes.json(),
      ]);

      setTasks(tasksData);
      setLeads(leadsData);
      setApplications(appsData);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Mark task complete
  const handleMarkComplete = async (taskId) => {
    try {
      setUpdatingTaskId(taskId);
      
      // Optimistic update
      setTasks(prev => prev.filter(task => task.id !== taskId));

      const res = await fetch(`/api/tasks/${taskId}/complete`, {
        method: 'POST',
      });

      if (!res.ok) {
        // Revert on error
        await fetchData();
        throw new Error('Failed to mark task complete');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingTaskId(null);
    }
  };

  // Format time
  const formatTime = (dateString) => {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Format date
  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  // Check if task is overdue
  const isOverdue = (dueAt) => {
    return new Date(dueAt) < new Date();
  };

  // Initial fetch and auto-refresh
  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5 * 60 * 1000); // 5 minutes
    return () => clearInterval(interval);
  }, [fetchData]);

  // Get lead name for application
  const getLeadName = (applicationId) => {
    const app = applications.find(a => a.id === applicationId);
    if (!app) return 'Unknown';
    const lead = leads.find(l => l.id === app.lead_id);
    return lead?.name || 'Unknown';
  };

  // Calculate stats
  const overdueTasks = tasks.filter(t => isOverdue(t.due_at)).length;
  const pendingTasks = tasks.filter(t => t.status === 'pending').length;
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;

  if (loading && tasks.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse space-y-6">
            <div className="h-8 bg-slate-200 rounded w-1/4"></div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-32 bg-slate-200 rounded-lg"></div>
              ))}
            </div>
            <div className="h-96 bg-slate-200 rounded-lg"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                  <ListTodo className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">LearnLynk Dashboard</h1>
                  <p className="text-sm text-slate-500">{formatDate(new Date().toISOString())}</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {lastRefresh && (
                <span className="text-xs text-slate-400">
                  Last updated: {lastRefresh.toLocaleTimeString()}
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={fetchData}
                disabled={loading}
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error Alert */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              {error}
            </div>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              &times;
            </button>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">Today's Tasks</CardTitle>
              <Calendar className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900">{tasks.length}</div>
              <p className="text-xs text-slate-500 mt-1">Tasks remaining</p>
            </CardContent>
          </Card>

          <Card className={overdueTasks > 0 ? 'border-red-200 bg-red-50' : ''}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">Overdue</CardTitle>
              <AlertCircle className={`h-4 w-4 ${overdueTasks > 0 ? 'text-red-500' : 'text-slate-400'}`} />
            </CardHeader>
            <CardContent>
              <div className={`text-3xl font-bold ${overdueTasks > 0 ? 'text-red-600' : 'text-slate-900'}`}>
                {overdueTasks}
              </div>
              <p className="text-xs text-slate-500 mt-1">Need attention</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">Leads</CardTitle>
              <Users className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900">{leads.length}</div>
              <p className="text-xs text-slate-500 mt-1">Active leads</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600">Applications</CardTitle>
              <FileText className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900">{applications.length}</div>
              <p className="text-xs text-slate-500 mt-1">In progress</p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <Tabs defaultValue="today" className="space-y-6">
          <TabsList className="bg-white border shadow-sm">
            <TabsTrigger value="today" className="data-[state=active]:bg-slate-100">
              Today's Tasks
              <Badge variant="secondary" className="ml-2">{tasks.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="leads" className="data-[state=active]:bg-slate-100">
              Leads
            </TabsTrigger>
            <TabsTrigger value="applications" className="data-[state=active]:bg-slate-100">
              Applications
            </TabsTrigger>
          </TabsList>

          {/* Today's Tasks Tab */}
          <TabsContent value="today">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-500" />
                  Today's Tasks
                </CardTitle>
                <CardDescription>
                  Tasks due today that need to be completed. Auto-refreshes every 5 minutes.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {tasks.length === 0 ? (
                  <div className="text-center py-12">
                    <CheckCircle2 className="mx-auto h-12 w-12 text-green-400" />
                    <h3 className="mt-4 text-lg font-medium text-slate-900">All caught up!</h3>
                    <p className="mt-2 text-sm text-slate-500">You have no tasks due today.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead>Lead</TableHead>
                        <TableHead>Application ID</TableHead>
                        <TableHead>Due At</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tasks.map(task => (
                        <TableRow key={task.id} className={isOverdue(task.due_at) ? 'bg-red-50' : ''}>
                          <TableCell>
                            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${taskColors[task.type]}`}>
                              {taskIcons[task.type]}
                              <span className="capitalize">{task.type}</span>
                            </div>
                          </TableCell>
                          <TableCell className="font-medium">
                            {getLeadName(task.application_id)}
                          </TableCell>
                          <TableCell>
                            <code className="text-xs bg-slate-100 px-2 py-1 rounded">
                              {task.application_id.slice(0, 8)}...
                            </code>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {isOverdue(task.due_at) && (
                                <AlertCircle className="h-4 w-4 text-red-500" />
                              )}
                              <span className={isOverdue(task.due_at) ? 'text-red-600 font-medium' : ''}>
                                {formatTime(task.due_at)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={statusColors[task.status]}>
                              {task.status.replace('_', ' ')}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              onClick={() => handleMarkComplete(task.id)}
                              disabled={updatingTaskId === task.id}
                              className="bg-green-600 hover:bg-green-700"
                            >
                              {updatingTaskId === task.id ? (
                                <RefreshCw className="h-4 w-4 animate-spin" />
                              ) : (
                                <>
                                  <CheckCircle2 className="h-4 w-4 mr-1" />
                                  Complete
                                </>
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Leads Tab */}
          <TabsContent value="leads">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-500" />
                  Leads
                </CardTitle>
                <CardDescription>
                  Prospective students in the system.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {leads.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">No leads found</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Stage</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {leads.map(lead => (
                        <TableRow key={lead.id}>
                          <TableCell className="font-medium">{lead.name}</TableCell>
                          <TableCell>{lead.email}</TableCell>
                          <TableCell>{lead.phone || '-'}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize">
                              {lead.stage}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Applications Tab */}
          <TabsContent value="applications">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-blue-500" />
                  Applications
                </CardTitle>
                <CardDescription>
                  Student applications linked to leads.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {applications.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">No applications found</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Application ID</TableHead>
                        <TableHead>Lead</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Payment Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {applications.map(app => {
                        const lead = leads.find(l => l.id === app.lead_id);
                        return (
                          <TableRow key={app.id}>
                            <TableCell>
                              <code className="text-xs bg-slate-100 px-2 py-1 rounded">
                                {app.id.slice(0, 8)}...
                              </code>
                            </TableCell>
                            <TableCell className="font-medium">
                              {lead?.name || 'Unknown'}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="capitalize">
                                {app.status.replace('_', ' ')}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge 
                                variant="outline" 
                                className={app.payment_status === 'paid' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}
                              >
                                {app.payment_status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Footer */}
        <div className="mt-8 text-center text-xs text-slate-400">
          <p>LearnLynk Technical Assessment - Demo Application</p>
          <p className="mt-1">Auto-refreshes every 5 minutes</p>
        </div>
      </main>
    </div>
  );
}
