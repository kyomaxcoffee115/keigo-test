export type AppId =
  | "apps"
  | "assets"
  | "asset_management"
  | "reservations"
  | "checkouts"
  | "returns"
  | "stocktakes"
  | "procurement"
  | "budgets"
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
  permission?: string;
}

export const catalogApps: CatalogApp[] = [
  {
    id: "assets",
    icon: "🎥",
    name: "機材台帳",
    description: "個体検索・詳細・QR・ラベル印刷",
    status: "available",
    permission: "assets.view",
  },
  {
    id: "asset_management",
    icon: "🧰",
    name: "機材設定",
    description: "新規登録・編集・親子機材設定",
    status: "available",
    roles: ["admin", "asset_manager"],
    permission: "assets.manage",
  },
  {
    id: "reservations",
    icon: "📅",
    name: "案件・予約",
    description: "撮影案件と予約カレンダー",
    status: "available",
    permission: "reservations.view",
  },
  {
    id: "checkouts",
    icon: "📦",
    name: "持出",
    description: "予約機材をQR読取で即時に持出確定",
    status: "available",
    permission: "reservations.manage",
  },
  {
    id: "returns",
    icon: "↩️",
    name: "返却",
    description: "QR返却検品、状態・返却場所の一括記録",
    status: "available",
    permission: "reservations.manage",
  },
  {
    id: "stocktakes",
    icon: "✅",
    name: "棚卸",
    description: "場所別棚卸、連続QR読取、差異解消",
    status: "available",
    permission: "stocktakes.view",
  },
  {
    id: "procurement",
    icon: "💴",
    name: "購買",
    description: "導入申請、承認、発注、入荷・検品",
    status: "available",
    permission: "procurement.view",
  },
  {
    id: "budgets",
    icon: "📈",
    name: "予算管理",
    description: "年度予算、消化状況、過年度比較",
    status: "available",
    permission: "budgets.view",
  },
  {
    id: "maintenance",
    icon: "🔧",
    name: "保守・事故",
    description: "修理、点検、破損、紛失",
    status: "available",
    permission: "maintenance.view",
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
    permission: "reports.view",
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
