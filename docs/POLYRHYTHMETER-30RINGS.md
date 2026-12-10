# POLYRHYTHMETER-30RINGS — Prototype 03 / Composition

[ローカル確認ページ](http://127.0.0.1:8080/works/2607-5/POLYRHYTHMETER-30RINGS.html)

DEBUG → TIME → TESTでCOMPOSITION LABが有効になる。COMPOSITION PRESETで比較し、
LISTEN FROM STARTで1倍速の開始前0.3秒から再生する。開始の30音は共通の
Web Audio時刻に予約する。SAVE A/Bで作曲条件を一時保存し、PLAY A/Bで呼び出す。
切替時はTEST時刻・速度、VIEW、表示範囲、マスター音量を保持する。
時間プリセットのNEAR ENDは共通周期の15.5秒前、1 YEARは365.25日。
LIVEはPrototype 02の固定条件で演奏する。

## 作曲プリセット

| プリセット | 周波数 | 初期値 |
|---|---|---|
| PENTATONIC | C3基準130.81 Hzから十二平均律で0,2,4,7,9をオクターブごとに割当 | A、広い音域。オクターブ折り返しは任意 |
| HARMONIC | F × b | F = 55 Hz |
| SUBHARMONIC | F / b | F = 3520 Hz |
| EQUAL DIVISION | fMin × (fMax / fMin)^(i/29) | 110–1760 Hz、昇順 |
| SINGLE FREQUENCY | 全リング同一 | 440 Hz |
| LEGACY | 旧Pitch Setまたは個別MIDI指定 | Prototype 02の音源、波形、Hits、エフェクト |

bは2〜31、iは0〜29。新方式は全リング共通のオクターブ移調を適用する。
[PITCH TABLE（30リング × 6方式）](POLYRHYTHMETER-30RINGS-pitches.csv)は
初期設定の定義周波数。UIは周期、周波数、リング1比、参考音名、セント差、
波形、Hits、ゲインを表示する。新方式では20 Hz未満、20 kHz超または
Nyquist以上を警告して当該音の出力を省略する。定義周波数は維持する。
PITCH CLASSは連続的なオクターブ内位置、FREQUENCYは定義周波数の対数を参照する。

新規5プリセットの共通条件はSINE、1 HIT、RESET、位相0、Sustain 0、
Attack 1/64 BEAT（7.8125 ms）、Decay 1/2 BEAT（250 ms）、
UNIFORM、GLOBAL GAIN 1、COMMON REVERB、RT60 4 BEATS、Wet 0.2、
Delay OFF、ローパスOFF。直接音はゼロから線形で立ち上がる。
指数減衰はピークの0.001倍まで下がり、最後の最大3 ms（またはDecayの1/4）で
線形にゼロへ着地する。全長はAttack＋Decay。TEST速度は直接音の時間を縮尺する。
聴感補正は簡易規則 clamp((f/220)^−0.18, 0.35, 1)。個別ゲインも指定可能。

## 音響

- DRYは直接音のみ。
- COMMONはシード3001の決定論的なステレオ擬似乱数を使う。LCGは
  s ← (1664525s + 1013904223) mod 2^32。振幅包絡10^(−3t/RT60)は
  t = RT60で0.001倍（−60 dB）になり、その後10 msでテーパーする。
  RT60はこの振幅包絡で定義し、テストで−60 dB点とPCMの再現性を確認する。
- BEAT-SYNC DELAYは1/16〜31 BEATSの指定された12分割。既定は1 BEAT、
  Feedback 0.6、Wet 0.2。Feedback上限0.8、最大指定遅延15.5秒。
- PERIODICは各リングに短いフィードバック・コムを1本使用する。
  遅延d = 0.027 + i×0.0017秒、帰還率g = 10^(−3d/RT60)。
  RT60 = k×b×0.5秒。kは1/4、1/2、1、2。コム特有の周期的な響きが
  あり、COMMONの拡散したノイズ残響とは異なる。どの方式もWetは加算式。
- 音響時間はBPMに対応する実秒へ変換する。RESONANCEの表示はエンベロープと
  RT60、ディレイ間隔に基づく近似。出力ミュートから独立して描画する。

30音の重なりを考慮し、振幅は30以上の重なり推定値で除算する。
コンプレッサーとソフトクリップを通してからMASTER VOLUMEを適用する。
ピーク表示はマスター出力の直近解析窓。比較切替では25 msのフェードを使用し、
退役グラフは最大1個で、32 ms後に解放する。ボイス上限はグラフ当たり256。
周期残響は短いDelayNode 30個、共通残響はConvolverNode 1個。
48 kHzのPCM生成単体をNodeで9回測定した中央値はRT60 2秒で2.15 ms、
15.5秒で13.97 ms。後者のステレオPCMは約5.96 MB。
Web Audio内部の畳み込み負荷、端末別の音切れ、長時間メモリは未実測。

## 最小周期

位相が戻る整数拍pは全bでp mod b = 0を満たすので、最小正値は
LCM(2,…,31) = 72,201,776,446,800拍。1 HITでリングを識別するイベント列も、
各リングの発音集合bℕを固定するためpは各bの倍数であり、同じ最小周期となる。
HARMONICとSUBHARMONICは周波数が単射で、既定の正のゲインも一定なので、
周波数と振幅を含むイベント列でも各リングを識別できる。
同音・異なる条件一般では識別可能性を別途評価する必要がある。
実音響は起点での残響初期化、フィルター、コンプレッサー、
聴取開始時刻や端末に依存するため、イベント周期から音響信号の厳密な周期を結論しない。

## 設定と変更履歴

VIEWはversion 2、COMPOSITIONとDEVELOPMENTはversion 3。
v1/v2のDEVELOPMENTは旧エンベロープの秒数と旧音響処理を保持してLEGACYで読み込む。
COMPOSITION読込はTEST限定で、VIEWや時刻を保持する。SCORE-DRAFT.jsonも
同じ読込口で利用できる。SCORE-DRAFT.txtとJSONは同じデータから生成し、
PITCH-TABLE.csvは同じ周波数表を使用する。SCOREには鑑賞設定を含めない。

変更したHTMLとCSSはCOMPOSITION LABを追加。app.mjsはTESTとの接続、
core.mjsは定義周波数の取り込み、audio.mjsは共通発音・音響・メーター、
views.mjsとrender.mjsは連続配色と響きの近似、settings.mjsは互換読込を担当する。
composition.mjs、acoustics.mjs、score.mjs、lab.mjsを追加した。
Prototype 02のソース・テスト・説明は
[復元用アーカイブ](archive/POLYRHYTHMETER-30RINGS-prototype02.tar.gz)、
保存済みVIEWは[設定JSON](archive/POLYRHYTHMETER-30RINGS-prototype02-view.json)に記録。

自動検証では正確な周波数・30音同時予約・A/BとVIEWの分離・旧設定の復元・
RT60計算・グラフ上限・出力形式を確認した。ブラウザ接続は利用可能なブラウザを
返さず、Chromeの操作もタイムアウトしたため聴感確認は未完了。
途中聴取、MUTE解除、タブ復帰は絶対時刻から次回イベントを再開する。
すでに鳴り始めた直接音と過去の残響の復元、CONTINUOUS位相と単独音試聴は
今回の実装に含めていない。

## Prototype 02以前の記録

# POLYRHYTHMETER-30RINGS — Prototype 02 / Visual Structure

更新日: 2026-12-10 JST。One composition. Multiple representations.

## 起動と確認

`npm run dev` または `npm run build` → `npm run serve`。
既に8080番のサーバーが起動している場合は再利用する。

<http://127.0.0.1:8080/works/2607-5/POLYRHYTHMETER-30RINGS.html>

LIVEは2027-01-01 00:00 JSTまでカウントダウンを表示する。
DEBUG → TIME → TESTで任意の経過秒を確認できる。

## Prototype 02の変更

初期表示はSTRUCTURE。30個の半径は `R * beats / 31`。
角速度は `2π / (beats * 0.5)` なので円周速度は全リングで `4πR / 31`。
RING COUNTを減らしても半径は拡大しない。OFFSETでは旧版の
`R * (0.24 + 0.76 * (beats - 1) / 30)` に切り替えられる。

SCORE/TIME/SOUNDはcore.mjsと既存audio.mjsが担当し、STRUCTURE/VIEWは
views.mjsとrender.mjsが担当する。VIEWの切替、パラメータ調整、ズーム／パン、
表示リセット、VIEW単体読込は演奏時刻・音声スケジューラーを変更しない。
音声OFFでも譜面上の発音イベントを使って描画する。

## VIEWの初期設定

全VIEW共通: PROPORTIONAL、30リング、線幅0.5px、リング不透明度0.35、
位相点半径2px・不透明度1、発音マーカーON（半径1.25px・不透明度0.7）、
拍マーカーOFF、背景#F2F2F2、前景#222222。

| VIEW | 基本形に追加するレイヤー | 配色 | 接続方式 |
|---|---|---|---|
| 00 STRUCTURE | なし | MONOCHROME | POLYLINE（非表示） |
| 01 GEOMETRY | GEOMETRY | MONOCHROME | POLYLINE |
| 02 TRACE | GEOMETRY、TRACE | MONOCHROME | POLYLINE |
| 03 CHROMATIC | GLOW | RING INDEX | POLYLINE（非表示） |
| 04 RESONANCE | RESONANCE | MONOCHROME | POLYLINE（非表示） |
| 05 SYNTHESIS | GEOMETRY、TRACE、GLOW、RADIAL、RESONANCE | RING INDEX | POLYGON |

GEOMETRYは不透明度0.5・線幅0.5px。SYNTHESISのみ接続線の色は旧版の#2868D7。
TRACEは31 BEATS（15.5秒）、間隔1/16 BEAT、496サンプル、不透明度0.06、減衰1.5。
各サンプルを絶対時刻から計算し、開始以前は除外する。自動品質変更は行わない。
最大4096サンプルとし、超過設定は明示的に拒否する。LENGTHがINTERVALの整数倍で
ない場合は範囲内の整数個のサンプルを使用する。

GLOW減衰1 BEAT、RADIAL減衰1 BEAT、RESONANCE減衰2 BEATS。
その他の強度・形状の既定値はviews.mjsに集約。
カラー方式はMONOCHROME、RING INDEX、PITCH CLASS、FREQUENCY、PERIOD。
音名は12音の等間隔色相、周波数は可聴域へ折り返した周波数の対数分布、
周期は2〜31の線形色相分布を使用する実験設定。

## 操作

公開UI: VIEW、LISTEN/MUTE、VOLUME、FULLSCREEN、ZOOM、RESET VIEW。
マウスホイール／ピンチで拡大縮小、ドラッグでパン。
キャンバスにフォーカスして矢印キーでパン、+/-でズーム、0で表示範囲だけを戻せる。
倍率は25〜800%。半径比・位相は座標変換前の同じ構造を使用する。
RESET VIEWはSTRUCTUREと倍率100%・移動量0へ戻す。
DEBUGのRESET PRESETは最後に選択したプリセットへ戻し、表示範囲は維持する。
手動のレイヤー調整はCUSTOM表示になる。プリセット切替は全視覚設定をその
プリセットの初期値へ置き換えるため、調整結果はJSONへ保存する。

## 設定の互換性とバックアップ

新規JSONはversion 2、kindはviewまたはdevelopment。
VIEW単体には視覚設定と表示範囲だけを含める。
全体設定にはTEST音楽設定・TEST時刻・速度・マスター音量も含める。
読込でLIVE/TESTや音声ON/OFFは切り替わらない。
LIVE中に全体設定を読んでもTESTの音楽設定はLIVEへ適用されない。
VIEW単体読込ボタンでは全体JSONから視覚設定だけを取り出すことも可能。
検証に失敗したJSONは適用しない。

version 1は秒数を0.5で割ってBEATSへ変換する。
TRACEの長さとサンプル数から間隔を復元し、旧OFFSET半径、RING INDEX配色、
接続方式とカスタム色、拍・発音マーカーを保持する。
旧GLOWの固定0.55秒は1.1 BEATSへ変換する。
新旧の描画範囲や画面レイアウトが異なるため、画面ピクセルの完全一致は保証しない。

`docs/archive/`に以下を保存した。

- `POLYRHYTHMETER-30RINGS-prototype01.tar.gz`: 変更前のHTML、全モジュール、説明書、テスト。
- `POLYRHYTHMETER-30RINGS-prototype01-defaults.json`: 旧版の初期設定。
- `POLYRHYTHMETER-30RINGS-prototype01-session.json`: ブラウザで調整中だった旧設定をEXPORT JSONで保存したもの。
- `POLYRHYTHMETER-30RINGS-session-migrated-v2.json`: 上記の変換済み全体設定。

調整中だったNETWORK・200サンプル・1.22秒の残像は、2.44 BEATS・
間隔0.0122 BEATとして移行している。比較する場合はIMPORT VIEW SETTINGSから
このJSONを選ぶと音楽や時刻を保持したまま表示だけ復元できる。
ソースの復元はtar.gzを別ディレクトリへ展開し、必要な旧ファイルを戻す。
Prototype 02で追加したviews.mjs/settings.mjsは旧版から参照されない。

## 変更ファイル

変更: POLYRHYTHMETER-30RINGS.html、30rings/app.mjs、core.mjs、render.mjs、style.css、
scripts/polyrhythmeter-30rings.test.js、本説明書。
追加: 30rings/views.mjs、settings.mjs、docs/archive/内のバックアップ。
音声エンジンaudio.mjs、音高表pitches.mjs、オリジナルPOLYRHYTHMETER.htmlは変更なし。
core.mjsは表示計算・設定処理を移動したのみで、音楽・時刻の規則は維持する。

## 検証結果と残る確認

`npm run check`: 全34テスト成功、ビルド成功、2485件のローカル参照を確認。
作品用17テストで等速性、プリセット、496サンプル、旧設定変換、配色、
各レイヤー、同一時刻の描画コマンド再現性を検証。
実際のapp.mjsハンドラーをDOM代替環境で実行し、VIEW変更・表示リセット・
パン／ズーム・VIEW読込で音声リセットが発生せずTEST時刻が保持されることを検証。

ChromeでSTRUCTUREの初期表示、比例半径、公開UI、TEST表示を確認。
DPR 1のSTRUCTUREはパネル表示で約0.1〜0.2ms/フレーム（CPU描画時間）。
ブラウザ操作が「ユーザーによる画面変更」で中断し、独立ブラウザ接続も利用不可だったため、
496サンプルの実ブラウザ負荷測定、Prototype 02のモバイル実表示、全画面操作の
再確認は未完了。モバイル向けCSSとピンチ処理は実装済み。
60fps保証、実機タッチ、長時間負荷・メモリ検証、ファイル選択を含むv2読込の
ブラウザ往復検証は今後の確認項目。

正式なSCORE、最終配色・タイポグラフィは指定どおり未確定。公開デプロイは未実施。

## Prototype 01の記録

以下は旧実装の記録。現在の表示仕様は上記Prototype 02を優先する。

# POLYRHYTHMETER-30RINGS — Prototype 01

## Start locally

Run `npm run dev` (build + watch + server), or `npm run build` and
`npm run serve`. The existing server uses port 8080. If it is already running,
reuse it instead of launching another instance.

Open <http://127.0.0.1:8080/works/2607-5/POLYRHYTHMETER-30RINGS.html>.
With a repository-root Live Server on port 5502, the built URL is
<http://127.0.0.1:5502/dist/works/2607-5/POLYRHYTHMETER-30RINGS.html>.

The source entry is `works/2607-5/POLYRHYTHMETER-30RINGS.html`. The build copies
its sibling `30rings/` modules automatically; there are no new dependencies or
build configuration changes. The original `POLYRHYTHMETER.html` is unchanged.
This prototype is available at its direct URL; it is not registered in the
portfolio index and has not been deployed.

## Inspect the prototype

1. On opening, LIVE uses the device's wall clock. Before 2027-01-01 00:00:00 JST
   it shows a countdown, static initial phases, and no sound.
2. Open DEBUG, choose TEST. The initial test position is 120 seconds.
3. Set TEST TIME in seconds and click APPLY TEST TIME to seek. TIME SPEED changes
   immediately while preserving the current test position. Use 0 to freeze.
4. LISTEN enables audio at the current logical position. MUTE never changes
   logical time or visuals. TEST at speed 0 is silent.
5. Compare POLYGON, POLYLINE, CURVE (Catmull–Rom), and NETWORK. NETWORK RANGE
   sets the number of following vertices connected to each vertex.
6. Each visual layer has visibility and opacity/intensity controls. RING COUNT
   affects visual display only; the composition always contains 30 voices.
7. TEST enables pitch set/root, filter, envelope, reverb, delay/division/feedback,
   stereo spread, global Hits and each ring's Hits/waveform/pitch/level controls.
   Level 0 mutes a ring. LIVE always restores the fixed composition.
8. EXPORT JSON saves visual settings, TEST composition, current TEST time, speed,
   and master volume. IMPORT validates the complete file before changing state.
   Import preserves the current mode and never enables sound. To reproduce a
   still frame, use the same settings and a TEST speed of 0. Reload defaults to
   LIVE; experimental settings are retained through explicit JSON exports.
9. FULLSCREEN expands the work and hides typography. Escape exits fullscreen or
   closes the panel. A viewport-filling fallback is available without the native API.

## Composition and clock

- Start: `2026-12-31T15:00:00Z` (2027-01-01 00:00 JST).
- Beats 2–31, 120 BPM, 0.5 seconds per beat, one evenly spaced Hit per ring by default.
- LCM is computed with BigInt: **72,201,776,446,800 beats**, or
  36,100,888,223,400 seconds. The timeline continues through successive cycles.
  Remaining time and percentage refer to the current common cycle. Percentage
  uses BigInt millisecond arithmetic and 16 decimal places.
- LIVE position is `(Date.now() - START_MS) / 1000`. Test time is a separate
  monotonic clock anchored with `performance.now()`.
- The 25ms audio scheduler maps absolute seconds onto `AudioContext.currentTime`
  and schedules only a 120ms future window. Clock discontinuities, delayed ticks,
  context resumption and foreground restoration clear queued audio and realign.
  Hidden tabs intentionally stop generating audio; logical time keeps advancing.
  On return, missed notes are skipped. Device clock and audio output latency limit
  cross-device synchronization; there is no network clock service.
- Muting removes voices and effect tails. Listening does not reconstruct already
  sounding notes or old effect tails; the next future events enter immediately.
- Orbit, geometry, trace, glow and resonance are pure functions of logical time,
  composition and visual settings. No frame history or random visual animation is
  accumulated. The same time/settings/viewport produce the same drawing commands;
  pixel antialiasing can vary between devices.

## Inheritance and provisional audio balance

The original's complete pitch-set table, ascending voicing, A root, one Hit,
cycling sine/triangle/square/sawtooth, 6ms attack, 160ms decay, 4kHz lowpass,
Q 0.6, 20% reverb, zero delay, 25% feedback and zero stereo spread are retained.
Its colors are actually assigned by ring index, not pitch frequency; the original
22-color palette repeats for rings 23–30. Pitch changes therefore do not recolor
rings in this prototype.

The default 30-note major pentatonic voicing spans approximately A3–F#9
(220–11,840 Hz). Sparse pitch sets can extend well above audibility; frequencies
above min(14,080 Hz, 45% of sample rate) are lowered by whole octaves. Each voice's
resolved frequency is shown in the TEST panel.

Voices are normalized by at least 30 (and by estimated overlap for dense Hits).
Buzzier waveforms retain the original attenuation. A compressor and bounded final
soft clip precede master volume. Voice count is capped at 256 with dropped events
reported in the panel. The reverb impulse uses a fixed seed. Extreme TEST speeds,
Hits and long envelopes may reach this cap. Final musical balance is provisional.

## Source map

- `works/2607-5/POLYRHYTHMETER-30RINGS.html`: entry and temporary UI.
- `works/2607-5/30rings/core.mjs`: clocks, composition, event math, import validation.
- `works/2607-5/30rings/pitches.mjs`: copied original palette and pitch sets.
- `works/2607-5/30rings/audio.mjs`: independent Web Audio scheduling and synth/effects.
- `works/2607-5/30rings/render.mjs`: independent Canvas layers in specified order.
- `works/2607-5/30rings/app.mjs`: controls, JSON import/export, lifecycle.
- `works/2607-5/30rings/style.css`: existing colors/font stack, responsive layout.
- `scripts/polyrhythmeter-30rings.test.js`: math, import, scheduler and rendering tests.

## Validation and remaining work

`npm run check` runs validation, all Node tests and the production build. New tests
cover start/LCM, independent time reconstruction, fractional scheduling boundaries,
bounded recent history, precise progress, LIVE isolation, invalid imports, clock
jumps/visibility, and identical frozen-frame draw commands in all four modes.

Chrome was used to verify the countdown, DEBUG controls, TEST mode, frozen
120-second position, NETWORK mode and LISTEN/MUTE state. Desktop and 412×968
mobile emulation displayed the orbit, geometry, trace and central bloom. The
panel reported roughly 0.3–1.1ms drawing time at DPR 1 in those desktop checks;
this is drawing CPU time, not an end-to-end GPU benchmark or a 60fps guarantee.

Remaining: actual mobile-device/audio listening checks, long-duration memory and
thermal profiling, browser differences in audio output and fullscreen, final
composition/timbre/level tuning, final typography and public-release presentation.
JSON file-picker round trips and background return have automated core coverage
but were not exercised end-to-end in the browser. No production deployment was
performed. All requested prototype feature groups are implemented.
