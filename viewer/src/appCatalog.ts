export type AppId =
  | "apps"
  | "assets"
  | "asset_management"
  | "reservations"
  | "workflows"
  | "procurement"
  | "maintenance"
  | "operations"
  | "admin"
  | "reports";

export interface CatalogApp {
  id: AppId | string;
  icon: string;
  name: string;
  description: string;
  status: "available" | "planned";
  roles?: string[];
}

export const catalogApps: CatalogApp[] = [
  {
    id: "assets",
    icon: "🎥",
    name: "機材台帳",
    description: "個体検索・詳細・QR・ラベル印刷",
    status: "available",
  },
  {
    id: "asset_management",
    icon: "🧰",
    name: "機材設定",
    description: "新規登録・編集・親子機材設定",
    status: "available",
    roles: ["admin", "asset_manager"],
  },
  {
    id: "workflows",
    icon: "📦",
    name: "持出・返却・棚卸",
    description: "予約持出、返却検品、場所別棚卸",
    status: "available",
  },
  {
    id: "reservations",
    icon: "📅",
    name: "案件・予約",
    description: "撮影案件と予約カレンダー",
    status: "available",
  },
  {
    id: "procurement",
    icon: "💴",
    name: "購買・予算",
    description: "申請、承認、発注、入荷、予算",
    status: "available",
  },
  {
    id: "maintenance",
    icon: "🔧",
    name: "保守・事故",
    description: "修理、点検、破損、紛失",
    status: "available",
  },
  {
    id: "operations",
    icon: "🛎️",
    name: "運用ダッシュボード",
    description: "通知、期限、横断検索、CSV出力",
    status: "available",
  },
  {
    id: "reports",
    icon: "📊",
    name: "レポート",
    description: "CSV、監査、集計、バックアップ",
    status: "available",
    roles: ["admin", "asset_manager", "purchaser_approver", "auditor"],
  },
  {
    id: "admin",
    icon: "🔐",
    name: "システム管理",
    description: "ユーザー、セッション、監査ログ",
    status: "available",
    roles: ["admin"],
  },
];
