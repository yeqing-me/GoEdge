import { Loader } from '@cloudflare/kumo/components/loader'
import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { ConsoleLayout } from '@/layouts/ConsoleLayout'
import { LoginPage } from '@/pages/LoginPage'

const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const MessagesPage = lazy(() => import('@/pages/MessagesPage').then((m) => ({ default: m.MessagesPage })))
const AboutPage = lazy(() => import('@/pages/AboutPage').then((m) => ({ default: m.AboutPage })))
const SetupPage = lazy(() => import('@/pages/SetupPage').then((m) => ({ default: m.SetupPage })))
const RecoverPage = lazy(() => import('@/pages/RecoverPage').then((m) => ({ default: m.RecoverPage })))

// Clusters & Nodes
const ClustersPage = lazy(() => import('@/pages/clusters/ClustersPage').then((m) => ({ default: m.ClustersPage })))
const ClusterDetailPage = lazy(() =>
  import('@/pages/clusters/ClusterDetailPage').then((m) => ({ default: m.ClusterDetailPage })),
)
const NodeCreateWizardPage = lazy(() =>
  import('@/pages/clusters/NodeCreateWizardPage').then((m) => ({ default: m.NodeCreateWizardPage })),
)
const NodeDetailPage = lazy(() =>
  import('@/pages/clusters/NodeDetailPage').then((m) => ({ default: m.NodeDetailPage })),
)
const NodeLogsPage = lazy(() => import('@/pages/clusters/NodeLogsPage').then((m) => ({ default: m.NodeLogsPage })))
const RegionsPage = lazy(() => import('@/pages/clusters/RegionsPage').then((m) => ({ default: m.RegionsPage })))
const GrantsPage = lazy(() => import('@/pages/clusters/GrantsPage').then((m) => ({ default: m.GrantsPage })))
const NodeTasksPage = lazy(() => import('@/pages/clusters/NodeTasksPage').then((m) => ({ default: m.NodeTasksPage })))

// Servers
const ServersPage = lazy(() => import('@/pages/servers/ServersPage').then((m) => ({ default: m.ServersPage })))
const ServerCreatePage = lazy(() =>
  import('@/pages/servers/ServerCreatePage').then((m) => ({ default: m.ServerCreatePage })),
)
const ServerDetailPage = lazy(() =>
  import('@/pages/servers/ServerDetailPage').then((m) => ({ default: m.ServerDetailPage })),
)
const ServerGroupsPage = lazy(() =>
  import('@/pages/servers/ServerGroupsPage').then((m) => ({ default: m.ServerGroupsPage })),
)
const AccessLogsPage = lazy(() =>
  import('@/pages/servers/AccessLogsPage').then((m) => ({ default: m.AccessLogsPage })),
)
const CertsPage = lazy(() => import('@/pages/servers/CertsPage').then((m) => ({ default: m.CertsPage })))
const CachePoliciesPage = lazy(() =>
  import('@/pages/servers/CachePoliciesPage').then((m) => ({ default: m.CachePoliciesPage })),
)
const CacheBatchPage = lazy(() =>
  import('@/pages/servers/CacheBatchPage').then((m) => ({ default: m.CacheBatchPage })),
)
const WAFPoliciesPage = lazy(() =>
  import('@/pages/servers/WAFPoliciesPage').then((m) => ({ default: m.WAFPoliciesPage })),
)
const IPListsPage = lazy(() => import('@/pages/servers/IPListsPage').then((m) => ({ default: m.IPListsPage })))
const MetricsPage = lazy(() => import('@/pages/servers/MetricsPage').then((m) => ({ default: m.MetricsPage })))

// DNS
const DNSClustersPage = lazy(() => import('@/pages/dns/DNSClustersPage').then((m) => ({ default: m.DNSClustersPage })))
const DNSProvidersPage = lazy(() =>
  import('@/pages/dns/DNSProvidersPage').then((m) => ({ default: m.DNSProvidersPage })),
)
const DNSIssuesPage = lazy(() => import('@/pages/dns/DNSIssuesPage').then((m) => ({ default: m.DNSIssuesPage })))
const DNSTasksPage = lazy(() => import('@/pages/dns/DNSTasksPage').then((m) => ({ default: m.DNSTasksPage })))

// Users, Admins, Logs, DB, Settings
const UsersPage = lazy(() => import('@/pages/users/UsersPage').then((m) => ({ default: m.UsersPage })))
const AdminsPage = lazy(() => import('@/pages/admins/AdminsPage').then((m) => ({ default: m.AdminsPage })))
const AuditLogsPage = lazy(() => import('@/pages/log/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })))
const DBNodesPage = lazy(() => import('@/pages/db/DBNodesPage').then((m) => ({ default: m.DBNodesPage })))
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const APINodesPage = lazy(() => import('@/pages/settings/APINodesPage').then((m) => ({ default: m.APINodesPage })))
const AdvancedSettingsPage = lazy(() =>
  import('@/pages/settings/AdvancedSettingsPage').then((m) => ({ default: m.AdvancedSettingsPage })),
)

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-kumo-subtle">
      <Loader size="lg" aria-label="加载中" />
    </div>
  )
}

function RequireAuth() {
  const { admin, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-kumo-canvas text-kumo-default">
        <Loader size="lg" aria-label="加载中" />
      </div>
    )
  }

  if (!admin) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/setup"
        element={
          <Suspense fallback={<PageFallback />}>
            <SetupPage />
          </Suspense>
        }
      />
      <Route
        path="/recover"
        element={
          <Suspense fallback={<PageFallback />}>
            <RecoverPage />
          </Suspense>
        }
      />

      <Route element={<RequireAuth />}>
        <Route element={<ConsoleLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/about" element={<AboutPage />} />

            {/* Servers */}
            <Route path="/servers" element={<ServersPage />} />
            <Route path="/servers/create" element={<ServerCreatePage />} />
            <Route path="/servers/logs" element={<AccessLogsPage />} />
            <Route path="/servers/certs" element={<CertsPage />} />
            <Route path="/servers/groups" element={<ServerGroupsPage />} />
            <Route path="/servers/components/cache" element={<CachePoliciesPage />} />
            <Route path="/servers/components/cache/batch" element={<CacheBatchPage />} />
            <Route path="/servers/components/waf" element={<WAFPoliciesPage />} />
            <Route path="/servers/iplists" element={<IPListsPage />} />
            <Route path="/servers/metrics" element={<MetricsPage />} />
            <Route path="/servers/:serverId" element={<ServerDetailPage />} />

            {/* Clusters & Nodes */}
            <Route path="/clusters" element={<ClustersPage />} />
            <Route path="/clusters/logs" element={<NodeLogsPage />} />
            <Route path="/clusters/regions" element={<RegionsPage />} />
            <Route path="/clusters/grants" element={<GrantsPage />} />
            <Route path="/clusters/tasks" element={<NodeTasksPage />} />
            <Route path="/clusters/:clusterId" element={<ClusterDetailPage />} />
            <Route path="/clusters/:clusterId/nodes/create" element={<NodeCreateWizardPage />} />
            <Route path="/clusters/:clusterId/nodes/:nodeId" element={<NodeDetailPage />} />

            {/* DNS */}
            <Route path="/dns" element={<DNSClustersPage />} />
            <Route path="/dns/providers" element={<DNSProvidersPage />} />
            <Route path="/dns/issues" element={<DNSIssuesPage />} />
            <Route path="/dns/tasks" element={<DNSTasksPage />} />

            {/* Users, Admins, Audit Logs */}
            <Route path="/users" element={<UsersPage />} />
            <Route path="/admins" element={<AdminsPage />} />
            <Route path="/log" element={<AuditLogsPage />} />

            {/* DB & Settings */}
            <Route path="/db" element={<DBNodesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/profile" element={<SettingsPage />} />
            <Route path="/settings/updates" element={<SettingsPage />} />
            <Route path="/settings/api" element={<APINodesPage />} />
          <Route path="/settings/advanced" element={<AdvancedSettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
