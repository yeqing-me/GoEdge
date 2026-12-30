package dbutils

import (
	"sync/atomic"
	"time"

	"github.com/iwind/TeaGo/Tea"
	"github.com/iwind/TeaGo/dbs"
)

var defaultDBOverride atomic.Pointer[dbs.DB]

// DefaultDB 返回当前主控默认数据库连接（支持热重载）
func DefaultDB() (*dbs.DB, error) {
	if db := defaultDBOverride.Load(); db != nil {
		return db, nil
	}
	return dbs.Default()
}

// ReloadDefaultDB 使用新的数据库连接替换当前默认连接池及所有已注册 DAO
func ReloadDefaultDB(newDB *dbs.DB, dbConfig *dbs.DBConfig) {
	if newDB == nil {
		return
	}

	oldDB := defaultDBOverride.Load()
	if oldDB == nil {
		oldDB, _ = dbs.Default()
	}

	if dbConfig != nil {
		globalCfg := dbs.GlobalConfig()
		if globalCfg != nil {
			if globalCfg.DBs == nil {
				globalCfg.DBs = map[string]*dbs.DBConfig{}
			}
			dbKey := globalCfg.Default.DB
			if dbKey == "" {
				dbKey = Tea.Env
			}
			globalCfg.DBs[dbKey] = dbConfig
		}
	}

	for _, dao := range dbs.AllDAOMapping() {
		if wrapper, ok := dao.(dbs.DAOWrapper); ok {
			if obj := wrapper.Object(); obj != nil {
				obj.Instance = newDB
			}
		}
	}

	defaultDBOverride.Store(newDB)

	if oldDB != nil && oldDB != newDB {
		go func(prev *dbs.DB) {
			time.Sleep(3 * time.Second)
			_ = prev.Close()
		}(oldDB)
	}
}
