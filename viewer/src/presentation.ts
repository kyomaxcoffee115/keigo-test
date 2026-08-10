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

export const avatarEmoji = (avatarKey: string): string =>
  ({
    cat: "🐈",
    dog: "🐕",
    rabbit: "🐇",
    fox: "🦊",
    bear: "🐻",
    penguin: "🐧",
    chicken: "🐔",
  })[avatarKey] ?? "🐾";
