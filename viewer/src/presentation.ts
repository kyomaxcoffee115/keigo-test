export const statusLabel = (status: string): string =>
  ({
    available: "利用可能",
    checked_out: "持出中",
    maintenance: "修理・点検中",
    damaged: "破損",
    lost: "紛失",
    retired: "利用終了",
    disposed: "廃棄",
  })[status] ?? status;

export const roleIcon = (roles: string[]): string =>
  roles.includes("admin")
    ? "🛡️"
    : roles.includes("asset_manager")
      ? "🎬"
      : roles.includes("purchaser_approver")
        ? "💼"
        : roles.includes("auditor")
          ? "🔎"
          : "👤";

export const roleIconFor = (role: string): string =>
  ({
    admin: "🛡️",
    asset_manager: "🎬",
    purchaser_approver: "💼",
    auditor: "🔎",
    user: "👤",
  })[role] ?? "👤";

export const roleLabelFor = (role: string): string =>
  ({
    admin: "システム管理者",
    asset_manager: "機材管理者",
    purchaser_approver: "購買・承認者",
    auditor: "監査閲覧者",
    user: "一般利用者",
  })[role] ?? role;

export const roleLabel = (roles: string[]): string =>
  roles.includes("admin")
    ? "システム管理者"
    : roles.includes("asset_manager")
      ? "機材管理者"
      : roles.includes("purchaser_approver")
        ? "購買・承認者"
        : roles.includes("auditor")
          ? "監査閲覧者"
          : "一般利用者";
