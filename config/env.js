// ============================================================
// 环境配置（开发 / 生产 一处切换）
//   dev  —— supabase 连本地局域网实例，便于实时调数据接口；登录/网关仍走线上
//   prod —— supabase 等全部使用 @wxshot/api 内置线上默认值
// ⚠️ 上线「构建 npm / 上传」前务必把 CURRENT_ENV 改回 'prod'
// ============================================================
const CURRENT_ENV = 'prod' // 'dev' | 'prod'

const ENV_CONFIG = {
  dev: {
    // 本地 supabase（REST 经 Kong 走 8000）。anon key 取自 supabase-localhost.txt
    supaUrl: 'http://192.168.0.39:8000',
    supaAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJhbm9uIiwKICAgICJpc3MiOiAic3VwYWJhc2UtZGVtbyIsCiAgICAiaWF0IjogMTY0MTc2OTIwMCwKICAgICJleHAiOiAxNzk5NTM1NjAwCn0.dc_X5iR_VP_qT0zsiyj_I_OZ2T9FtRU2BBNWN8Bu4GE',
    // gatewayUrl / baseUrl / apiUrl 不填 = 用 SDK 内置线上网关（登录、内容安全等仍走线上）
  },
  prod: {
    // 留空 = 全部使用 @wxshot/api 内置生产默认值
  },
}

export const APP_ENV = CURRENT_ENV
export const isDev = CURRENT_ENV === 'dev'
// 直接展开传给 injectApp(...)；prod 下为空对象 = 用 SDK 默认
export const injectConfig = ENV_CONFIG[CURRENT_ENV]
