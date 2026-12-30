export interface SystemStatus {
  configured: boolean
  newInstalled: boolean
  needInitPassword?: boolean
  demoMode: boolean
  recoverMode: boolean
  version: string
  productName: string
  systemName: string
  showVersion: boolean
  allowRememberLogin: boolean
}

export interface Admin {
  id: number
  fullname: string
  username: string
  isSuper: boolean
  modules: string[]
  regionChanged?: boolean
}

export interface LoginResult {
  requireOtp: boolean
  sid?: string
  admin?: Admin
}

export interface OTPResult {
  admin: Admin
}

export interface BadgeSummary {
  unreadMessages: number
  unreadNodeLogs: number
  unreadIPItems: number
  hasNodeTasks: boolean
  hasErrorNodeTasks: boolean
  hasDNSTasks: boolean
  hasErrorDNSTasks: boolean
}

export interface TrafficStatItem {
  label: string
  day: string
  hour?: string
  bytes: number
  cachedBytes: number
  attackBytes: number
  countRequests: number
  countCachedRequests: number
  countAttackRequests: number
  countIPs?: number
}

export interface TopDomainStatItem {
  serverId: number
  domain: string
  countRequests: number
  bytes: number
}

export interface UpgradeInfoItem {
  count: number
  version: string
}

export interface MetricChartStat {
  keys: string[]
  time: string
  value: number
  count: number
  total: number
}

export interface MetricChartData {
  chart: {
    id: number
    name: string
    widthDiv: number
    isOn: boolean
    maxItems: number
    type: string
  }
  item: {
    id: number
    name: string
    period: number
    periodUnit: string
    valueType: string
    valueTypeName: string
    keys: string[]
  }
  stats: MetricChartStat[]
}

export interface DashboardData {
  defaultNodeClusterId: number
  countServers: number
  countAuditingServers: number
  countNodeClusters: number
  countNodes: number
  countOfflineNodes: number
  countUsers: number
  countAPINodes: number
  countOfflineAPINodes: number
  countDBNodes: number
  todayTrafficBytes: number
  todayCountIPs: number
  countWeakAdmins: number
  diskUsageWarning: string
  xffPrompt?: boolean
  currentVersion: string
  newVersion: string
  newVersionDownloadURL: string
  nodeUpgradeInfo: UpgradeInfoItem
  apiNodeUpgradeInfo: UpgradeInfoItem
  hourlyTrafficStats: TrafficStatItem[]
  dailyTrafficStats: TrafficStatItem[]
  topDomainStats: TopDomainStatItem[]
  metricCharts?: MetricChartData[]
  localLowerVersionAPINode?: {
    exePath: string
    runtimeVersion: string
    fileVersion: string
  } | null
  canGoServers: boolean
  canGoNodes: boolean
  canGoSettings: boolean
  canGoUsers: boolean
}

export interface MessageItem {
  id: number
  role: string
  isRead: boolean
  body: string
  level: string
  datetime: string
  params: string
  type: string
  cluster?: { id: number; name: string } | null
  node?: { id: number; name: string } | null
}
