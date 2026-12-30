const METRIC_KEY_ITEMS: [string, string][] = [
  ['${remoteAddr}', '会依次根据X-Forwarded-For、X-Real-IP、RemoteAddr获取，适用于前端可能有别的反向代理的情形，存在被伪造的可能'],
  ['${rawRemoteAddr}', '返回直接连接服务的客户端原始IP地址'],
  ['${remoteUser}', '通过基本认证填入的用户名'],
  ['${requestURI}', '包含参数，比如/hello?name=lily'],
  ['${requestPath}', '不包含参数，比如/hello'],
  ['${requestURL}', '比如https://example.com/hello?name=lily'],
  ['${requestMethod}', '比如GET、POST等'],
  ['${scheme}', 'http或https'],
  ['${requestPathExtension}', '请求路径中的文件扩展名，包括点符号，比如.html、.png'],
  ['${requestPathLowerExtension}', '请求路径中的文件扩展名小写形式，包括点符号，比如.html、.png'],
  ['${host}', '通常是请求的域名'],
  ['${proto}', '包含版本的HTTP请求协议，类似于HTTP/1.0'],
  ['${arg.NAME}', '单个URL参数值'],
  ['${referer}', '请求来源Referer URL'],
  ['${referer.host}', '请求来源Referer URL域名'],
  ['${header.NAME}', '单个Header值，比如${header.User-Agent}'],
  ['${cookie.NAME}', '单个cookie值，比如${cookie.sid}'],
]

export function MetricKeyDescriptions() {
  return (
    <details className="text-xs text-kumo-subtle">
      <summary className="cursor-pointer">统计对象变量说明</summary>
      <div className="mt-2 flex flex-col gap-1">
        {METRIC_KEY_ITEMS.map(([key, description]) => (
          <div key={key}>
            <code>{key}</code>：{description}
          </div>
        ))}
      </div>
    </details>
  )
}
