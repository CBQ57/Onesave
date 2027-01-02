# OneSave

動画を見ながら、残したい区間を選んで保存できる Chrome 拡張機能です。動画・音声・GIF の変換には、同じ PC の Windows 用連携ツールを使います。

[OneSave ウェブサイト](https://onesave.pages.dev/) · [Windows 版とインストール手順](https://onesave.pages.dev/#setup)

[![OneSave の紹介動画。保存、トリミング、クロップの操作を36秒で紹介します。](media/OneSave.webp)](https://github.com/CBQ57/Onesave/blob/main/media/OneSave.mp4)

[▶ 音声付きで見る（36秒）](https://github.com/CBQ57/Onesave/blob/main/media/OneSave.mp4) · [MP4をダウンロード](https://github.com/CBQ57/Onesave/raw/main/media/OneSave.mp4)

**6.0.0** で VideoSave から Onesave に名称を変更しました。旧版の拡張機能 ID と保存先設定を引き継ぎます。

## 使い方

| 操作 | 動作 |
| --- | --- |
| 動画の保存ボタンを左クリック | 現在の設定で保存。処理中にもう一度押すと停止 |
| 保存ボタンを右クリック | 形式、画質、フレームレート、保存先を指定 |
| 切り抜き | タイムラインの両端で区間を設定。終了位置を変えると末尾の最大 2 秒を再生 |
| Alt ＋ ホイール | タイムラインを拡大・縮小 |
| クロップ | 比率を選び、枠をドラッグして構図を調整 |
| ツールバーのアイコン | 動画の HTTPS URL を入力。保存中は一覧を自動表示 |
| ツールバーの「一覧」 | 全タブの進捗・順番待ち・保存先を確認。停止、再試行、履歴の消去、同時保存数の変更（1〜3件） |

拡張機能の履歴はブラウザのセッション内で直近50件まで保持します。終了後の自動再開には対応していません。プレイリストは1件として表示します。

YouTube（Shorts を含む）、X、Instagram、TikTok、Reddit、Threads に保存ボタンを表示します。ほかのサイトでは URL 入力から yt-dlp 対応ページを指定できます。サイトの仕様や公開状態によって取得できない動画があります。

- 動画　MP4、MKV、WebM、MOV
- 音声　MP3、M4A、WAV、FLAC、Opus
- アニメーション　GIF

## インストール

Windows x64 と Chrome、Brave、Edge などの Chromium系ブラウザが必要です。拡張機能の手動読み込みと Native Messaging に対応した環境でご利用ください。ブラウザからの保存時に単体アプリを開く必要はありません。

1. [OneSave ウェブサイト](https://onesave.pages.dev/#setup) のセットアップを入手するか、下記の手順でビルドします。
2. オフラインで導入する場合だけ、セットアップと同じ場所に「packages」フォルダーを作成し、[Tools.cs](native/Tools.cs) に記載された配布ファイルを元の名前のまま置いてください。同梱版の場合は ZIP 全体を展開します。
3. Onesave_6.0.0_Setup.exe を実行し、内容を確認して「OK」を押します。初回は [yt-dlp](https://github.com/yt-dlp/yt-dlp/releases)、[FFmpeg と FFprobe](https://github.com/GyanD/codexffmpeg/releases)、[Deno](https://github.com/denoland/deno/releases) のうち不足分を自動で取得します（最大約188 MB）。配布ファイルは SHA-256 で検証し、既存のツールは上書きしません。
4. ブラウザの拡張機能管理画面（`chrome://extensions/`、`brave://extensions/`、`edge://extensions/` など）を開き、デベロッパーモードをオンにします。「パッケージ化されていない拡張機能を読み込む」で、完了画面に表示されたフォルダーを選びます。新規導入時は `%LOCALAPPDATA%\Programs\Onesave\extension` です。
5. 動画のページを再読み込みしてください。

### VideoSave 5.8 からの更新

保存中の処理を終え、単体アプリを閉じてからセットアップを実行してください。既存のツールがそろっていれば、再取得は不要です。旧版のフォルダー名と内部接続名 `jp.videosave.bridge` は互換性のため維持しています。拡張機能の一覧で旧版の再読み込みボタンを押し、動画ページを更新してください。旧版の削除や再登録は不要です。

## ソースからビルド

Windows x64 の .NET Framework 4.x の C# コンパイラーを使います。リポジトリを展開し、ルートで `build.cmd` を実行すると、`dist` 内にセットアップ、`Bridge.exe`、単体アプリ `Onesave.exe` が生成されます。インストール後に Python 3 がある場合は、以下で拡張機能 ID とホストの応答をローカルで検査できます。

```bat
py tests\probe.py "%LOCALAPPDATA%\Programs\Onesave"
```

## 権限とデータ

- `storage` は保存設定と編集状態、`nativeMessaging` は Windows の連携ツールとの通信に使います。
- 対応サイトではページ内の動画と投稿リンクを検出します。保存時は指定した URL と設定を連携ツールに渡し、配信元にアクセスします。
- 保存する権利のあるコンテンツで利用してください。各外部ツールのライセンスはそれぞれの配布元を参照してください。
- UI に使用した Astryx のライセンス表記は `extension/panel.html` と `extension/page.js` に含まれます。
