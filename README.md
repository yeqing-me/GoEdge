# GoEdge

本项目基于 GoEdge (https://goedge.cloud, Copyright (c) 2020, LiuXiangChao) 二次开发, 原项目采用 BSD 3-Clause 协议, 本仓库修改部分同样遵循 BSD 3-Clause 协议.

## 致谢

- `dns/` 组件基于 [Rain-kl/OpenFlare](https://github.com/Rain-kl/OpenFlare) 的 [`components/dns`](https://github.com/Rain-kl/OpenFlare/tree/main/components/dns) 开发, 保留原作者的提交记录.
- `dns/` 组件沿用原仓库的 GNU Affero General Public License v3.0 only (AGPL-3.0-only) 协议, 许可文本见 [`dns/LICENSE`](dns/LICENSE).

## 安装

### 发布包

从 GitHub Release 下载对应程序包:

- `edge-admin-linux-amd64-v0.0.1.zip`: Admin 管理平台, 内含 API 节点和 Node 安装包
- `edge-api-linux-amd64-v0.0.1.zip`: 独立 API 节点, 内含 Node 安装包
- `edge-node-linux-amd64-v0.0.1.zip`: 边缘节点 `amd64`
- `edge-node-linux-arm64-v0.0.1.zip`: 边缘节点 `arm64`

以下命令以安装到 `/usr/local/goedge` 为例.

### 安装 Admin 和 API

推荐直接安装 Admin 包, 包内已经包含 API 节点:

```sh
sudo mkdir -p /usr/local/goedge
cd /usr/local/goedge
sudo unzip /path/to/edge-admin-linux-amd64-v0.0.1.zip
cd edge-admin
sudo ./bin/edge-admin service
sudo systemctl start edge-admin
```

启动后访问 `http://<服务器IP>:7788`, 按页面安装向导配置 API 节点, MySQL 数据库和管理员账号. 数据库可以使用已有 MySQL, 也可以在 `x86_64` 环境下使用向导提供的 MySQL 一键安装.

Admin 默认监听 `7788` 端口. 如需修改端口或启用 HTTPS, 编辑 `edge-admin/configs/server.yaml` 后重启服务:

```sh
sudo systemctl restart edge-admin
```

### 安装独立 API 节点

如不使用 Admin 内置 API 节点, 可以单独部署:

```sh
sudo mkdir -p /usr/local/goedge
cd /usr/local/goedge
sudo unzip /path/to/edge-api-linux-amd64-v0.0.1.zip
cd edge-api
sudo ./bin/edge-api service
sudo systemctl start edge-api
```

首次部署需要通过 Admin 初始化或手动准备 `edge-api/configs/api.yaml`, `edge-api/configs/db.yaml` 和 `edge-api/configs/.db.yaml`. 配置模板位于 `edge-api/configs/api.template.yaml` 和 `edge-api/configs/db.template.yaml`.

### 安装 Node 边缘节点

按服务器架构选择 `amd64` 或 `arm64` 程序包:

```sh
sudo mkdir -p /usr/local/goedge
cd /usr/local/goedge
sudo unzip /path/to/edge-node-linux-amd64-v0.0.1.zip
```

实际部署时, `arm64` 请下载 `edge-node-linux-arm64-v0.0.1.zip` 并保持解压后的目录名为 `edge-node`.

Node 通常由 API 节点或 Admin 后台统一安装和管理. 手动部署时, 需要先配置 `edge-node/configs/api_node.yaml` 中的 `rpc.endpoints`, `nodeId` 和 `secret`, 然后启动:

```sh
cd /usr/local/goedge/edge-node
sudo ./bin/edge-node service
sudo systemctl start edge-node
```

### 默认目录

- Admin 根目录: `/usr/local/goedge/edge-admin`
- Admin 配置目录: `/usr/local/goedge/edge-admin/configs`
- Admin 日志目录: `/usr/local/goedge/edge-admin/logs`
- 内置 API 根目录: `/usr/local/goedge/edge-admin/edge-api`
- 独立 API 根目录: `/usr/local/goedge/edge-api`
- Node 根目录: `/usr/local/goedge/edge-node`
- 业务数据保存在 `edge-api/configs/db.yaml` 指定的 MySQL 数据库中.
