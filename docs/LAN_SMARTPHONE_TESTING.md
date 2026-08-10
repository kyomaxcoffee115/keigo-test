# CINEGU ローカルLAN・スマートフォン検証手順

対象: Windows + WSL2 上で CINEGU を起動し、同じWi-Fi/LANに接続したスマートフォン・PCから検証する場合。

> この手順は開発・検証用です。インターネット側へポートを開放したり、ルーターのポート転送を設定したりしないでください。

## 結論: 公開するポート

Windows側でLANに公開する必要があるのは **TCP 5173 のみ** です。TCP 3000 の公開・Windowsファイアウォール許可・Windowsポート転送は、通常のCINEGU画面利用では不要です。

| ポート | 役割 | スマートフォンから公開 | Windowsファイアウォール | Windows→WSL2転送 |
| --- | --- | --- | --- | --- |
| 5173 | Vue/Viteの画面とAPIプロキシ | 必要 | 必要（Privateのみ） | WSL2のNAT構成では必要な場合がある |
| 3000 | Hono API | 不要 | 不要 | 不要 |

画面はすべて `/api/v1/...` という相対URLでAPIを呼び出します。ViteがWSL2内部で `127.0.0.1:3000` のAPIへ転送するため、スマートフォンは `5173` だけに接続します。

```text
スマートフォン
  │ http://WindowsのLAN IP:5173
  ▼
Windows: TCP 5173 （ファイアウォール許可・必要ならportproxy）
  ▼
WSL2: Vite / Vue :5173
  │ /api/* を内部転送
  ▼
WSL2: Hono API :3000
```

## 通常時の安全な構成

- 実行環境は `microsoft-standard-WSL2` であることを確認済みです。
- Viewerは既定で `127.0.0.1:5173` にだけ待受し、LANには公開しません。
- Viteの `/api` プロキシ先は `http://127.0.0.1:3000` です。
- バックエンドは既定で `localhost:5173` と `127.0.0.1:5173` だけを送信元として許可します。

Windowsの実際のファイアウォール規則や `portproxy` の内容はWSL2から読み出せません。下記のPowerShell確認コマンドで、Windows上で確認してください。

## 起動方法

WSL2のプロジェクトディレクトリで、ターミナルを2つ開いて実行します。

```bash
cd /home/kyo/workspace/keigo-test
npm run dev:backend
```

```bash
cd /home/kyo/workspace/keigo-test
npm run dev:viewer
```

## LAN検証時だけの一時的な起動方法

LAN検証を再度行うときだけ、WindowsのLAN IPを `192.168.1.20` と読み替え、次のように起動します。検証後は両サーバーを停止し、通常の起動方法へ戻してください。

```bash
cd /home/kyo/workspace/keigo-test
FRONTEND_ORIGIN=http://192.168.1.20:5173 npm run dev:backend
```

```bash
cd /home/kyo/workspace/keigo-test
npm run dev --workspace viewer -- --host 0.0.0.0
```

このときだけ、下記のWindows側設定を行います。

## Windows側の設定（WSL2 NAT構成の場合）

Windows PowerShellを**管理者として**起動します。まず、WindowsのWi-Fi/LAN IPv4アドレスを確認します。

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -match '^(10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|192\.168\.)' } |
  Select-Object IPAddress, InterfaceAlias
```

例としてWindowsのIPが `192.168.1.20` なら、スマートフォンで開くURLは次です。

```text
http://192.168.1.20:5173
```

### 1. Windowsファイアウォールで5173だけを許可

同一LANからだけ許可する規則を追加します。

```powershell
New-NetFirewallRule `
  -DisplayName 'CINEGU development viewer (LAN)' `
  -Direction Inbound `
  -Action Allow `
  -Protocol TCP `
  -LocalPort 5173 `
  -RemoteAddress LocalSubnet `
  -Profile Private
```

すでに同名の規則が存在するときは、追加せず内容を確認してください。

### 2. WindowsからWSL2へ5173を転送

WSL2がNATネットワークの場合のみ必要です。まずWSL2のIPをWSL2ターミナルで取得します。

```bash
hostname -I
```

表示された最初のIPv4アドレス（例: `172.25.33.239`）を `WSL_IP` に指定します。Windows PowerShell（管理者）で実行します。

```powershell
netsh interface portproxy add v4tov4 `
  listenaddress=0.0.0.0 listenport=5173 `
  connectaddress=WSL_IP connectport=5173
```

例:

```powershell
netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=5173 connectaddress=172.25.33.239 connectport=5173
```

WSL2を完全に停止・再起動するとIPが変わる場合があります。その場合は、既存の5173転送を削除してから新しいIPで作り直します。

```powershell
netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=5173
```

Windows 11のWSLミラーネットワーク構成など、LANからすでに到達できる環境では `portproxy` は不要です。WindowsのLAN IPで5173へ接続できるなら、追加しないでください。

## 3000を公開してしまった場合の整理

3000はAPI直通用であり、スマートフォン検証には不要です。意図してAPI単体をテストする場合を除き、公開規則と転送は削除することを推奨します。

現在の転送設定の確認:

```powershell
netsh interface portproxy show v4tov4
```

5173向け以外のCINEGU用3000転送を自分で作成していた場合の削除:

```powershell
netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=3000
```

有効な受信ファイアウォール規則のうち、5173・3000を対象にするものを確認:

```powershell
Get-NetFirewallRule -Direction Inbound -Enabled True | ForEach-Object {
  $rule = $_
  Get-NetFirewallPortFilter -AssociatedNetFirewallRule $rule |
    Where-Object { $_.LocalPort -in '5173', '3000' } |
    Select-Object @{Name='RuleName'; Expression={$rule.DisplayName}}, LocalPort, Protocol
}
```

3000用として自分で作った規則は、表示名を確認したうえで削除します。Windows標準・他アプリの規則は削除しないでください。

```powershell
Remove-NetFirewallRule -DisplayName '作成した3000用規則の正確な表示名'
```

## 接続確認と切り分け

1. Windowsで `http://localhost:5173` を開く。
2. Windowsで `Test-NetConnection <WindowsのLAN IP> -Port 5173` を実行し、`TcpTestSucceeded : True` を確認する。
3. スマートフォンをPCと同じWi-Fiへ接続する。ゲストWi-Fiやモバイル回線は使わない。
4. スマートフォンで `http://<WindowsのLAN IP>:5173` を開く。
5. ログイン時に「許可されていない送信元」と表示されたら、両サーバーを再起動してページを再読み込みする。

```powershell
Test-NetConnection 192.168.1.20 -Port 5173
```

| 症状 | 確認・対処 |
| --- | --- |
| スマホでページが開かない | 5173のWindowsファイアウォール規則、WSL2の5173転送、同一Wi-Fi、Windows LAN IPを確認する。 |
| 画面は開くがログインで送信元エラー | 古いバックエンドが動作中の可能性がある。バックエンドを再起動する。 |
| APIエラーになる | WSL2でバックエンドが `3000` で起動しているか確認する。3000をWindowsに公開する必要はない。 |
| WSL再起動後に開けない | WSL IPが変化した可能性がある。`hostname -I` を再確認し、5173のportproxyを更新する。 |

## 終了後

検証終了後は、開発サーバーを `Ctrl+C` で停止してください。LAN公開を恒常的に不要にするなら、作成した5173用のWindowsファイアウォール規則とportproxyも削除します。
