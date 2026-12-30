import { Loader } from '@cloudflare/kumo/components/loader'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { api } from '@/api/client'
import { useAuth } from '@/auth/AuthContext'
import { WindowMinimalScrollbar } from '@/components/MinimalScrollbar'
import { ConsoleLayout } from '@/layouts/ConsoleLayout'
import { LoginPage } from '@/pages/LoginPage'
import { RegionValidatePage } from '@/pages/RegionValidatePage'
import { LogTabsLayout } from '@/pages/log/LogTopTabs'
import { SettingsTabsLayout } from '@/pages/settings/SettingsTopTabs'

const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const MessagesPage = lazy(() => import('@/pages/MessagesPage').then((m) => ({ default: m.MessagesPage })))
const SetupPage = lazy(() => import('@/pages/SetupPage').then((m) => ({ default: m.SetupPage })))
const SetupConfirmPage = lazy(() => import('@/pages/SetupConfirmPage').then((m) => ({ default: m.SetupConfirmPage })))
const RecoverPage = lazy(() => import('@/pages/RecoverPage').then((m) => ({ default: m.RecoverPage })))
const InitPasswordPage = lazy(() =>
  import('@/pages/InitPasswordPage').then((m) => ({ default: m.InitPasswordPage })),
)
const LoginTicketPage = lazy(() =>
  import('@/pages/LoginTicketPage').then((m) => ({ default: m.LoginTicketPage })),
)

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
const ServerSiteLayout = lazy(() =>
  import('@/pages/servers/ServerSiteLayout').then((m) => ({ default: m.ServerSiteLayout })),
)
const ServerOverviewPage = lazy(() =>
  import('@/pages/servers/ServerOverviewPage').then((m) => ({ default: m.ServerOverviewPage })),
)
const ServerDomainsPage = lazy(() =>
  import('@/pages/servers/ServerDomainsPage').then((m) => ({ default: m.ServerDomainsPage })),
)
const ServerSettingsPage = lazy(() =>
  import('@/pages/servers/ServerSettingsPage').then((m) => ({ default: m.ServerSettingsPage })),
)
const ServerWAFPolicyPage = lazy(() =>
  import('@/pages/servers/ServerWAFPages').then((m) => ({ default: m.ServerWAFPolicyPage })),
)
const ServerWAFIPAdminPage = lazy(() =>
  import('@/pages/servers/ServerWAFPages').then((m) => ({ default: () => <m.ServerWAFPolicyPage section="ipadmin" /> })),
)
const ServerWAFGroupDetailPage = lazy(() =>
  import('@/pages/servers/ServerWAFPages').then((m) => ({ default: m.ServerWAFGroupDetailPage })),
)
const ServerWAFIPListPage = lazy(() =>
  import('@/pages/servers/ServerWAFPages').then((m) => ({ default: m.ServerWAFIPListPage })),
)
const ServerStatsPage = lazy(() =>
  import('@/pages/servers/ServerStatsPage').then((m) => ({ default: m.ServerStatsPage })),
)
const LocationSettingsPage = lazy(() =>
  import('@/pages/servers/LocationSettingsPage').then((m) => ({ default: m.LocationSettingsPage })),
)
const ServerGroupsPage = lazy(() =>
  import('@/pages/servers/ServerGroupsPage').then((m) => ({ default: m.ServerGroupsPage })),
)
const ServerGroupDetailPage = lazy(() =>
  import('@/pages/servers/ServerGroupDetailPage').then((m) => ({ default: m.ServerGroupDetailPage })),
)
const GroupWAFGroupsPage = lazy(() =>
  import('@/pages/servers/ServerGroupExtraSections').then((m) => ({
    default: () => <m.GroupWAFPolicyPage section="groups" />,
  })),
)
const GroupWAFIPAdminPage = lazy(() =>
  import('@/pages/servers/ServerGroupExtraSections').then((m) => ({
    default: () => <m.GroupWAFPolicyPage section="ipadmin" />,
  })),
)
const GroupWAFGroupDetailPage = lazy(() =>
  import('@/pages/servers/ServerGroupExtraSections').then((m) => ({ default: m.GroupWAFGroupDetailPage })),
)
const AccessLogsPage = lazy(() =>
  import('@/pages/servers/AccessLogsPage').then((m) => ({ default: m.AccessLogsPage })),
)
const AccessLogSettingsPage = lazy(() =>
  import('@/pages/servers/AccessLogSettingsPage').then((m) => ({ default: m.AccessLogSettingsPage })),
)
const CertsPage = lazy(() => import('@/pages/servers/CertsPage').then((m) => ({ default: m.CertsPage })))
const CertDetailPage = lazy(() =>
  import('@/pages/servers/CertDetailPage').then((m) => ({ default: m.CertDetailPage })),
)
const AcmeTasksPage = lazy(() =>
  import('@/pages/servers/AcmePages').then((m) => ({ default: m.AcmeTasksPage })),
)
const AcmeUsersPage = lazy(() =>
  import('@/pages/servers/AcmePages').then((m) => ({ default: m.AcmeUsersPage })),
)
const AcmeAccountsPage = lazy(() =>
  import('@/pages/servers/AcmePages').then((m) => ({ default: m.AcmeAccountsPage })),
)
const CertOcspPage = lazy(() =>
  import('@/pages/servers/AcmePages').then((m) => ({ default: m.CertOcspPage })),
)
const CachePoliciesPage = lazy(() =>
  import('@/pages/servers/CachePoliciesPage').then((m) => ({ default: m.CachePoliciesPage })),
)
const CachePolicyDetailPage = lazy(() =>
  import('@/pages/servers/CachePolicyDetailPage').then((m) => ({ default: m.CachePolicyDetailPage })),
)
const CacheBatchPage = lazy(() =>
  import('@/pages/servers/CacheBatchPage').then((m) => ({ default: m.CacheBatchPage })),
)
const CacheTaskDetailPage = lazy(() =>
  import('@/pages/servers/CacheTaskDetailPage').then((m) => ({ default: m.CacheTaskDetailPage })),
)
const WAFPoliciesPage = lazy(() =>
  import('@/pages/servers/WAFPoliciesPage').then((m) => ({ default: m.WAFPoliciesPage })),
)
const WAFPolicyDetailPage = lazy(() =>
  import('@/pages/servers/WAFPolicyDetailPage').then((m) => ({ default: m.WAFPolicyDetailPage })),
)
const WAFGroupDetailPage = lazy(() =>
  import('@/pages/servers/WAFGroupDetailPage').then((m) => ({ default: m.WAFGroupDetailPage })),
)
const IPListsPage = lazy(() => import('@/pages/servers/IPListsPage').then((m) => ({ default: m.IPListsPage })))
const IPListDetailPage = lazy(() =>
  import('@/pages/servers/IPListDetailPage').then((m) => ({ default: m.IPListDetailPage })),
)
const IPItemAccessLogsPage = lazy(() =>
  import('@/pages/servers/IPListDetailPage').then((m) => ({ default: m.IPItemAccessLogsPage })),
)
const MetricsPage = lazy(() => import('@/pages/servers/MetricsPage').then((m) => ({ default: m.MetricsPage })))
const MetricDetailPage = lazy(() =>
  import('@/pages/servers/MetricDetailPage').then((m) => ({ default: m.MetricDetailPage })),
)
const MetricChartDetailPage = lazy(() =>
  import('@/pages/servers/MetricChartDetailPage').then((m) => ({ default: m.MetricChartDetailPage })),
)

// Clusters extras
const ClusterSettingsPage = lazy(() =>
  import('@/pages/clusters/ClusterSettingsPage').then((m) => ({ default: m.ClusterSettingsPage })),
)
const NodeSettingsPage = lazy(() =>
  import('@/pages/clusters/NodeSettingsPage').then((m) => ({ default: m.NodeSettingsPage })),
)
const RegionNodesPage = lazy(() =>
  import('@/pages/clusters/ClusterExtrasPages').then((m) => ({ default: m.RegionNodesPage })),
)
const GlobalNodesPage = lazy(() =>
  import('@/pages/clusters/ClusterExtrasPages').then((m) => ({ default: m.GlobalNodesPage })),
)
const GrantDetailPage = lazy(() =>
  import('@/pages/clusters/ClusterExtrasPages').then((m) => ({ default: m.GrantDetailPage })),
)
const NodeTaskDetailPage = lazy(() =>
  import('@/pages/clusters/ClusterExtrasPages').then((m) => ({ default: m.NodeTaskDetailPage })),
)

// DNS
const DNSClustersPage = lazy(() => import('@/pages/dns/DNSClustersPage').then((m) => ({ default: m.DNSClustersPage })))
const DNSProvidersPage = lazy(() =>
  import('@/pages/dns/DNSProvidersPage').then((m) => ({ default: m.DNSProvidersPage })),
)
const DNSClusterDetailPage = lazy(() =>
  import('@/pages/dns/DNSDetailsPages').then((m) => ({ default: m.DNSClusterDetailPage })),
)
const DNSProviderDetailPage = lazy(() =>
  import('@/pages/dns/DNSDetailsPages').then((m) => ({ default: m.DNSProviderDetailPage })),
)
const DNSDomainDetailPage = lazy(() =>
  import('@/pages/dns/DNSDetailsPages').then((m) => ({ default: m.DNSDomainDetailPage })),
)
const DNSIssuesPage = lazy(() => import('@/pages/dns/DNSIssuesPage').then((m) => ({ default: m.DNSIssuesPage })))
const DNSTasksPage = lazy(() => import('@/pages/dns/DNSTasksPage').then((m) => ({ default: m.DNSTasksPage })))

// Users, Admins, Logs, DB, Settings
const UsersPage = lazy(() => import('@/pages/users/UsersPage').then((m) => ({ default: m.UsersPage })))
const UserDetailPage = lazy(() =>
  import('@/pages/users/UserDetailPage').then((m) => ({ default: m.UserDetailPage })),
)
const AdminsPage = lazy(() => import('@/pages/admins/AdminsPage').then((m) => ({ default: m.AdminsPage })))
const AdminDetailPage = lazy(() =>
  import('@/pages/admins/AdminDetailPage').then((m) => ({ default: m.AdminDetailPage })),
)
const AuditLogsPage = lazy(() => import('@/pages/log/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })))
const LogSettingsPage = lazy(() =>
  import('@/pages/log/LogExtrasPages').then((m) => ({ default: m.LogSettingsPage })),
)
const LogCleanPage = lazy(() => import('@/pages/log/LogExtrasPages').then((m) => ({ default: m.LogCleanPage })))
const DBNodesPage = lazy(() => import('@/pages/db/DBNodesPage').then((m) => ({ default: m.DBNodesPage })))
const DBNodeDetailPage = lazy(() =>
  import('@/pages/db/DBNodeDetailPage').then((m) => ({ default: m.DBNodeDetailPage })),
)
const ProfilePage = lazy(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const APINodeDetailPage = lazy(() =>
  import('@/pages/settings/APINodeDetailPage').then((m) => ({ default: m.APINodeDetailPage })),
)
const APIMethodStatsPage = lazy(() =>
  import('@/pages/settings/APINodeDetailPage').then((m) => ({ default: m.APIMethodStatsPage })),
)
const SettingsServerPage = lazy(() =>
  import('@/pages/settings/SettingsResourcesPages').then((m) => ({ default: m.SettingsServerPage })),
)
const SettingsLoginPage = lazy(() =>
  import('@/pages/settings/SettingsResourcesPages').then((m) => ({ default: m.SettingsLoginPage })),
)
const SettingsDatabasePage = lazy(() =>
  import('@/pages/settings/SettingsResourcesPages').then((m) => ({ default: m.SettingsDatabasePage })),
)
const SettingsDatabaseCleanPage = lazy(() =>
  import('@/pages/settings/SettingsResourcesPages').then((m) => ({ default: m.SettingsDatabaseCleanPage })),
)
const SettingsDatabaseCleanSettingPage = lazy(() =>
  import('@/pages/settings/SettingsResourcesPages').then((m) => ({ default: m.SettingsDatabaseCleanSettingPage })),
)
const SettingsTransferPage = lazy(() =>
  import('@/pages/settings/SettingsTransferPage').then((m) => ({ default: m.SettingsTransferPage })),
)
const SettingsUpgradePage = lazy(() =>
  import('@/pages/settings/SettingsTransferPage').then((m) => ({
    default: () => <m.SettingsPlaceholderPage title="升级" />,
  })),
)
const SettingsBackupPage = lazy(() =>
  import('@/pages/settings/SettingsTransferPage').then((m) => ({
    default: () => <m.SettingsPlaceholderPage title="备份" />,
  })),
)

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-kumo-subtle">
      <Loader size="lg" aria-label="加载中" />
    </div>
  )
}

function RootRedirect() {
  const { admin, loading } = useAuth()
  const [statusLoading, setStatusLoading] = useState(true)
  const [target, setTarget] = useState('/login')

  useEffect(() => {
    let cancelled = false
    api
      .get<import('@/api/types').SystemStatus>('/system/status')
      .then((status) => {
        if (cancelled) return
        if (!status.configured) setTarget('/setup')
        else if (status.newInstalled) setTarget('/setup/confirm')
        else if (status.recoverMode) setTarget('/recover')
        else if (status.needInitPassword) setTarget('/initPassword')
        else setTarget(admin ? '/dashboard' : '/login')
      })
      .catch(() => {
        if (!cancelled) setTarget(admin ? '/dashboard' : '/login')
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [admin])

  if (loading || statusLoading) {
    return <PageFallback />
  }
  return <Navigate to={target} replace />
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
  if (admin.regionChanged) {
    return <RegionValidatePage />
  }

  return <Outlet />
}

export function App() {
  return (
    <>
      <WindowMinimalScrollbar />
      <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/login/ticket"
        element={
          <Suspense fallback={<PageFallback />}>
            <LoginTicketPage />
          </Suspense>
        }
      />
      <Route
        path="/initPassword"
        element={
          <Suspense fallback={<PageFallback />}>
            <InitPasswordPage />
          </Suspense>
        }
      />
      <Route
        path="/setup"
        element={
          <Suspense fallback={<PageFallback />}>
            <SetupPage />
          </Suspense>
        }
      />
      <Route
        path="/setup/confirm"
        element={
          <Suspense fallback={<PageFallback />}>
            <SetupConfirmPage />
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

            {/* Servers */}
            <Route path="/servers" element={<ServersPage />} />
            <Route path="/servers/create" element={<ServerCreatePage />} />
            <Route path="/servers/logs" element={<AccessLogsPage />} />
            <Route path="/servers/logs/settings" element={<AccessLogSettingsPage />} />
            <Route path="/servers/certs" element={<CertsPage />} />
            <Route path="/servers/certs/acme" element={<AcmeTasksPage />} />
            <Route path="/servers/certs/acme/users" element={<AcmeUsersPage />} />
            <Route path="/servers/certs/acme/accounts" element={<AcmeAccountsPage />} />
            <Route path="/servers/certs/ocsp" element={<CertOcspPage />} />
            <Route path="/servers/certs/:certId" element={<CertDetailPage />} />
            <Route path="/servers/groups" element={<ServerGroupsPage />} />
            <Route path="/servers/groups/:groupId" element={<ServerGroupDetailPage />} />
            <Route path="/servers/groups/:groupId/waf/groups" element={<GroupWAFGroupsPage />} />
            <Route path="/servers/groups/:groupId/waf/groups/:wafGroupId" element={<GroupWAFGroupDetailPage />} />
            <Route path="/servers/groups/:groupId/waf/ipadmin" element={<GroupWAFIPAdminPage />} />
            <Route path="/servers/groups/:groupId/waf/ipadmin/:ipSection" element={<GroupWAFIPAdminPage />} />
            <Route path="/servers/groups/:groupId/settings/:section" element={<ServerGroupDetailPage />} />
            <Route path="/servers/components/cache" element={<CachePoliciesPage />} />
            <Route path="/servers/components/cache/batch" element={<CacheBatchPage />} />
            <Route path="/servers/components/cache/batch/tasks/:taskId" element={<CacheTaskDetailPage />} />
            <Route path="/servers/components/cache/:policyId" element={<CachePolicyDetailPage />} />
            <Route path="/servers/components/cache/:policyId/:section" element={<CachePolicyDetailPage />} />
            <Route path="/servers/components/waf" element={<WAFPoliciesPage />} />
            <Route path="/servers/components/waf/:policyId" element={<WAFPolicyDetailPage />} />
            <Route path="/servers/components/waf/:policyId/groups/:groupId" element={<WAFGroupDetailPage />} />
            <Route path="/servers/components/waf/:policyId/ipadmin/:ipSection" element={<WAFPolicyDetailPage />} />
            <Route path="/servers/components/waf/:policyId/:section" element={<WAFPolicyDetailPage />} />
            <Route path="/servers/iplists" element={<IPListsPage />} />
            <Route path="/servers/iplists/:listId" element={<IPListDetailPage />} />
            <Route path="/servers/iplists/:listId/items/:itemId/logs" element={<IPItemAccessLogsPage />} />
            <Route path="/servers/iplists/:listId/:section" element={<IPListDetailPage />} />
            <Route path="/servers/metrics" element={<MetricsPage />} />
            <Route path="/servers/metrics/:itemId" element={<MetricDetailPage />} />
            <Route path="/servers/metrics/:itemId/charts/:chartId" element={<MetricChartDetailPage />} />
            <Route path="/servers/metrics/:itemId/charts/:chartId/:section" element={<MetricChartDetailPage />} />
            <Route path="/servers/metrics/:itemId/:section" element={<MetricDetailPage />} />
            <Route
              path="/servers/:serverId/waf"
              element={
                <ServerWAFPolicyPage
                  section="overview"
                />
              }
            />
            <Route
              path="/servers/:serverId/waf/logs"
              element={<ServerWAFPolicyPage section="logs" />}
            />
            <Route
              path="/servers/:serverId/waf/transfer"
              element={<ServerWAFPolicyPage section="transfer" />}
            />
            <Route path="/servers/:serverId/waf/groups" element={<ServerWAFPolicyPage section="groups" />} />
            <Route path="/servers/:serverId/waf/overview" element={<ServerWAFPolicyPage section="overview" />} />
            <Route path="/servers/:serverId/waf/groups/:wafGroupId" element={<ServerWAFGroupDetailPage />} />
            <Route path="/servers/:serverId/waf/ipadmin" element={<ServerWAFIPAdminPage />} />
            <Route path="/servers/:serverId/waf/ipadmin/:ipSection" element={<ServerWAFIPAdminPage />} />
            <Route path="/servers/:serverId/waf/ip-lists/:type" element={<ServerWAFIPListPage />} />
            <Route path="/servers/:serverId" element={<ServerSiteLayout />}>
              <Route index element={<ServerOverviewPage />} />
              <Route path="domains" element={<ServerDomainsPage />} />
              <Route path="settings" element={<ServerSettingsPage />} />
              <Route path="settings/:section" element={<ServerSettingsPage />} />
              <Route path="settings/compression/:sub" element={<ServerSettingsPage />} />
              <Route path="logs" element={<AccessLogsPage />} />
              <Route path="stats" element={<ServerStatsPage />} />
              <Route path="stats/:section" element={<ServerStatsPage />} />
              <Route path="locations/:locationId/settings" element={<LocationSettingsPage />} />
              <Route path="locations/:locationId/settings/:section" element={<LocationSettingsPage />} />
            </Route>

            {/* Clusters & Nodes */}
            <Route path="/clusters" element={<ClustersPage />} />
            <Route path="/clusters/logs" element={<NodeLogsPage />} />
            <Route path="/clusters/nodes" element={<GlobalNodesPage />} />
            <Route path="/clusters/createNode" element={<NodeCreateWizardPage />} />
            <Route path="/clusters/regions" element={<RegionsPage />} />
            <Route path="/clusters/regions/nodes" element={<RegionNodesPage />} />
            <Route path="/clusters/regions/:regionId/nodes" element={<RegionNodesPage />} />
            <Route path="/clusters/grants" element={<GrantsPage />} />
            <Route path="/clusters/grants/:grantId" element={<GrantDetailPage />} />
            <Route path="/clusters/grants/:grantId/test" element={<GrantDetailPage />} />
            <Route path="/clusters/tasks" element={<NodeTasksPage />} />
            <Route path="/clusters/tasks/:taskId" element={<NodeTaskDetailPage />} />
            <Route path="/clusters/:clusterId" element={<ClusterDetailPage />} />
            <Route path="/clusters/:clusterId/settings/:section" element={<ClusterSettingsPage />} />
            <Route path="/clusters/:clusterId/nodes/create" element={<NodeCreateWizardPage />} />
            <Route path="/clusters/:clusterId/nodes/:nodeId" element={<NodeDetailPage />} />
            <Route path="/clusters/:clusterId/nodes/:nodeId/install" element={<NodeDetailPage initialTab="install" />} />
            <Route path="/clusters/:clusterId/nodes/:nodeId/logs" element={<NodeLogsPage />} />
            <Route path="/clusters/:clusterId/nodes/:nodeId/settings/:section" element={<NodeSettingsPage />} />

            {/* DNS */}
            <Route path="/dns" element={<DNSClustersPage />} />
            <Route path="/dns/clusters/:clusterId" element={<DNSClusterDetailPage />} />
            <Route path="/dns/providers" element={<DNSProvidersPage />} />
            <Route path="/dns/providers/:providerId" element={<DNSProviderDetailPage />} />
            <Route path="/dns/domains/:domainId" element={<DNSDomainDetailPage />} />
            <Route path="/dns/issues" element={<DNSIssuesPage />} />
            <Route path="/dns/tasks" element={<DNSTasksPage />} />

            {/* Users, Admins, Audit Logs */}
            <Route path="/users" element={<UsersPage />} />
            <Route path="/users/:userId" element={<UserDetailPage />} />
            <Route path="/users/:userId/:section" element={<UserDetailPage />} />
            <Route path="/admins" element={<AdminsPage />} />
            <Route path="/admins/:adminId" element={<AdminDetailPage />} />
            <Route path="/admins/:adminId/:section" element={<AdminDetailPage />} />
            <Route element={<LogTabsLayout />}>
              <Route path="/log" element={<AuditLogsPage />} />
              <Route path="/log/settings" element={<LogSettingsPage />} />
              <Route path="/log/clean" element={<LogCleanPage />} />
            </Route>
            <Route path="/profile" element={<ProfilePage />} />

            {/* DB & Settings */}
            <Route element={<SettingsTabsLayout section="basic" />}>
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/settings/ui" element={<SettingsPage />} />
              <Route path="/settings/security" element={<SettingsPage />} />
              <Route path="/settings/updates" element={<SettingsPage />} />
              <Route path="/settings/server" element={<SettingsServerPage />} />
              <Route path="/settings/login" element={<SettingsLoginPage />} />
            </Route>
            <Route path="/settings/profile" element={<Navigate to="/profile" replace />} />
            <Route element={<SettingsTabsLayout section="advanced" />}>
              <Route path="/db" element={<DBNodesPage />} />
              <Route path="/db/:nodeId" element={<DBNodeDetailPage />} />
              <Route path="/db/:nodeId/:section" element={<DBNodeDetailPage />} />
              <Route path="/settings/database" element={<SettingsDatabasePage />} />
              <Route path="/settings/database/clean" element={<SettingsDatabaseCleanPage />} />
              <Route path="/settings/database/clean-setting" element={<SettingsDatabaseCleanSettingPage />} />
              <Route path="/settings/database/cleanSetting" element={<SettingsDatabaseCleanSettingPage />} />
              <Route path="/settings/transfer" element={<SettingsTransferPage />} />
              <Route path="/settings/master" element={<APINodeDetailPage />} />
              <Route path="/settings/master/method-stats" element={<APIMethodStatsPage />} />
              <Route path="/settings/master/:section" element={<APINodeDetailPage />} />
              <Route path="/settings/api" element={<Navigate to="/settings/master" replace />} />
              <Route path="/settings/api/*" element={<Navigate to="/settings/master" replace />} />
            </Route>
            <Route path="/settings/advanced" element={<Navigate to="/settings/master" replace />} />
            <Route path="/settings/upgrade" element={<SettingsUpgradePage />} />
            <Route path="/settings/backup" element={<SettingsBackupPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
    </>
  )
}
