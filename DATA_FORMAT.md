# posture-vection-lab 0.14.0 記録形式（同期・自動提示・推定CVA・練習・プリセット・V1 28 試行）

0.4.0 で足したもの。ほかの項目（フレームの列、IMU、基準など）は 0.3.x から変わらない。

## 0.17.0 で増えたもの・変わったもの（既存のキーは消していない）
- 練習の 2 回目（動く練習で押さなかったとき、1 回だけ）：試行の `label` = `practice_moving_strong`（id は今までどおり `practice_1_redo1`）。`speedAbs`・`stim2.omegaDegS` = 22.5、`stimSec` = 15、`mode` = stream、`dir` = 1（前進）
- 事象 `practice_felt_redo` に `strong`（下の practiceStrong と同じ）・`guide: 'felt_strong'`・`text`。2 回目も押さなかったら事象 `practice_no_press`
- `meta.experiment.practiceLog`：`notPressed`（押さなかった練習の試行 id）・`strongNotPressed`・`version`（`PR-20261217`。0.16.x の練習は null）。`feltRedo` の最大は 1
- `meta.experiment.v1Design`：`practiceVersion`・`practiceStrong`（`{ version, label, pattern, dir, amount, style, omegaDegS, stimSeconds, guide }`）・`endNod`（V1 の終わりの文）。`guides.felt_strong` に案内の文
- 練習の作りが 0.16.0〜0.16.1（P08・P09 の途中まで：同じ刺激を最大 2 回）と 0.17.0 からで違う。`practiceLog.version` で区別する（練習は解析に使わない）

## 0.14.0 で増えたもの・変わったもの（既存のキーは消していない）
- `meta.experiment.stimulusVersion`：`S-20261216`（新の刺激）か `0.13.0`（旧の刺激）。`meta.experiment.version` は `0.14.0`。`config.stimVersion`：`new`／`old`
- 新の版だけ：
  - `meta.experiment.v1Design.set`：`v22s`（22 試行）。`cells`・`order`・`break.afterTrial`（11）・`passagesId`（R-20261217）・`practice`・`demo`
  - `meta.experiment.space`：種、B、周期のつなぎ方、配置、密度（多め・少なめ）、格子の間隔
  - `meta.experiment.camera`：ω、R、ストリームの速さ v、far、near、画角、Dmax（mm・px）、d0、中央の空き、向きの符号、パターンごとのカメラの動き
  - `meta.experiment.screenTable`：22 条件の画面上の量（粒の数・被覆率・平均の速さ °/s・平均の直径 px、1 秒・60 フレーム、等速 ω）。イベント `screen_table` にも同じもの
  - `stimulus_start.stim2`：パターン、R、向き（dirLevel・dirSign）、配置、量、密度、ω（°/s）、ストリームの速さ v（m/s）、提示のしかた、空間の点の数・密度・格子の間隔
  - `stimulus_end.screen.meanDiameterPxMean`：平均の直径（px）
  - 新の版の `speedAbs` は ω（°/s）。ストリームも ω で持ち、v = ω × R で進む
  - `meta.experiment.equalize` は出さない（そろえない）
- 0.16.1：説明の文の ID は I-20261217（`practiceLog.instructionIds`・`v1Design.instructions`。文は `practiceLog.texts` に原文のまま）
- 0.16.0：新の版の V1 は `v1Design.set = 'v20e'`（20 試行、全部 style = appear）。`v1Design.cellList`（条件の一覧と表示名）、`stimSeconds`（20）・`omegaDegS`・`streamSpeedMS`・`break`（`every` 7、`afterTrials` [7, 14]、`offerEndAt` 5、`callAt` 7）・`feltButton`・`instructions`（I-20261216）。追加のラベル：`wheelGrid_{dir}_low_appear`・`wheel_{dir}_{amount}_appear`・`staticGrid_appear_high`
  - 休憩ごとの気分の悪さ：`meta.experiment.sicknessBreaks`（`afterTrial`・`value`・`decision`）。`break_start.afterTrial`・`breakNo`。`meta.experiment.sickness` は最後の休憩の値
  - 文章は 1 試行 1 本（`passageId` = `tXX`）
  - 練習のやり直し：イベント `practice_felt_redo`、`practiceLog.feltRedo`（0〜2）、試行 ID `practice_1_redo1`・`practice_1_redo2`、`guide_shown.guide = 'felt_coach'`
  - `meta.experiment.breakEvery`・`breaksAt`・`sickOffer`・`feltCoach`
- 0.15.0：新の版の V1 は `v1Design.set = 'v26s'`（26 試行）。足したラベル：`drumGrid_{fall|rise}_high_appear`・`streamGrid_{fall|rise}_high_appear`（`stimulus_start.layout = 'grid'`）。休憩は `v1Design.break.afterTrial = 13`。文章集は R-20261218（t01〜t52）
- 画角：`meta.experiment.fovDeg`（新の版）、`v1Design.fovDeg`・`camera.fovDeg`・`screenTable.fovDeg`（縦の画角、°）。`v1Design.cameraR`・`v1Design.clearing`・`v1Design.defaults` も追加
- 準備の秒数：`meta.experiment.readySeconds`（新の版の V1 は 5、ほかは 3）、`v1Design.readySeconds`・`v1Design.ready`。`stimulus_start.stim2.readySec`
- `stimulus_start.readyBaseline`（新の版の V1）：試行ごとの頭の傾きの基準。準備の終わり 4 秒（始めの 1 秒を除く）の有効なフレームの中央値。`rule`・`windowSec`・`frames`・`headInclination`・`headDelta`・`pitch`・`cvaEstSmooth`・`distanceCm`
- `v1Design.onsetSec`：本番の基準のプリセットの加速の時間（調整ページで決める、既定 2.5 秒）
- 新の版のラベル：`wheel_<向き>_<量>_<提示>`、`wheelGrid_<向き>_high_appear`、`wheelB_<向き>_high_appear`、`drum_…`、`stream_…`、`static_appear_high`、`static_onset_low`
- 文章集 `R-20261217`（新の版）。旧の版は `R-20261216` のまま

## 0.13.0 で増えたもの・変わったもの（既存のキーは消していない）
- `meta.saveConfirm`：`{ rule: 'SG-20261216', requestedAt, method, confirmedAt }`。`method` は `shared`（共有の画面）・`downloaded`・`cancelled`。`confirmedAt` は実験者が「保存できた」を押した時刻（保存したファイルの中では、押す前に書き出すので null のまま。端末の保管の中の記録に入る）。null の回は未保存として扱う
- 回の終わりに自動で出すファイルはなくした。保存は JSON 1 つ（`<meta.id>.json`）だけ（events の CSV も自動では出さない。中身は JSON の `events` と同じ）
- V1 v20：本番の提示時間の既定 30 秒（`meta.experiment.config.stimSeconds`・`v1Design.stimSeconds`）。練習は 15 秒（`v1Design.practiceStimSeconds`）。`stimulus_start` に `stimSec`（その試行の提示時間）
- 文章集 `R-20261216`（`meta.experiment.passages.id`・`v1Design.passagesId`）。本番の `passageId` は 2 本を `+` でつないだ形（例 `t05+t17`）。練習・静止読書は今どおり 1 本（`pr1`・`pr2`・`pre1`）

## 0.12.0 で増えたもの・変わったもの（既存のキーは消していない）
- `meta.subject.attempt`（同じ被験者・実験モードの何回目の試みか、この端末で）・`meta.subject.mode`（v1／v2 など）。`meta.subject.run` はいつも空
- ファイル名（`meta.id`）：`被験者ID_実験モード_vection_開始時刻`
- `meta.experiment.seedRule`：種の決め方（`FNV-1a(subjectId|runLabel)`、runLabel はいつも空）

## 被験者・時計（`meta`）
| キー | 中身 |
|---|---|
| `subject` | `{id, condition, run, memo}`。CVAカメラの `meta.subject` と同じ形。`condition` は `fixed`／`handheld` |
| `clock` | `{dateNowMs, perfNowMs, timeOrigin}`：記録開始時の `Date.now()` と `performance.now()` の組。CVAカメラの `meta.clock` と同じ |
| `id` | 被験者IDがあるとき `P01_fixed1_vection_<ISO時刻>`、ないとき `posture-vection-<ISO時刻>` |

## wall_ms
フレーム行・イベントの全てに `wall_ms` がある。`wall_ms = clock.dateNowMs + (t − clock.perfNowMs)`（Unix epoch ミリ秒）。CVAカメラの `wall_ms` と同じ式なので、2台の時計が合っていれば直接比べられる。画面スリープで `performance.now()` が止まる端末では `t` が実時間より遅れるが、`wall_ms` は記録開始時の `Date.now()` が基準なので影響が小さい（CVAカメラ dual_test3 の経験）。ただし記録中にスリープした場合は `wall_ms` も遅れる。

## うなずき同期のイベント
| type | 主なキー | 意味 |
|---|---|---|
| `sync_cue` | `which`（`start`／`end`） | 同期のうなずきの待機を始めた時刻 |
| `nod_detected` | `which`、`peakDeg`、`backDeg`、`peakT`、`peak_wall_ms` | うなずきを検出。`peak_wall_ms` が頭が最も下がった時刻（CVAカメラの `nod_detected.min_wall_ms` に対応） |
| `nod_timeout` | `which` | 終了のうなずきを90秒待って検出できなかった（開始側は待ち続ける） |
| `nod_skipped` | `which` | 実験者がスキップした |

検出条件：頭部傾きの変化 `headDelta` が、直前の基準（合図から0.6〜1.6秒前の中央値）より10°以上下がり、山の高さの0.5まで戻ったとき。開始から1秒以内は使わない。CVAカメラの `NOD` と同じ値。

## 自動提示
`meta.experiment` に `plan`（V1の試行リスト）、`blocks`（V2のブロック）、`seed`、`config`、`scriptDesign`、`syncDesign` が入る。`seed = FNV-1a(subjectId|runLabel)` なので、同じIDと回なら同じ順序になる。

### 実験モード（`config.runMode`）
| 値 | 内容 |
|---|---|
| `v1` | 条件比較。20試行：形3×動き方4（前進）12、後退（等速）3、ホイール上部（等速）1、静止対照4。静止は連続しない |
| `v2` | 姿勢連動の介入。3ブロック（`vection`／`static`／`none`）を被験者ごとの順序で。基準＋m°をn秒超えると試行を開始し、戻ると終了。`static` は同じドット場を止めたまま、`none` はドットを出さない（どちらも試行は同じ条件で記録する） |
| `adaptive`、`random` | 0.3.x の手動の方法（旧） |

### 流れ
`ready`（3秒）→ `nod_start`（うなずきを待つ。待ち時間の上限なし）→ `pre`（静止読書、既定60秒）→ V1：試行20回（`ready`3秒 → `stim` → `rest`）／V2：ブロック3回（間に `blockgap` 10秒）→ `nod_end` → 終了。

### 追加のイベント
`block_start`／`block_end`（`block`、`blockIndex`、`seconds`）、`script_plan`（`plan`、`blocks`）、`operator_skip`（`what`）、`stimulus_end.cause` に `block_end`（V2でブロックの時間が来た）、`operator_skip` が増えた。`stimulus_start` に `block`（V2）と `order`（V1の順番）がある。フレーム行には `block`、`blockIndex` の列が増えた。

## 実験者用の操作
提示画面の段階表示（上部の文字）を3回続けてタップすると、「うなずきをスキップ」「試行／ブロックをスキップ」が出る。被験者の通常画面には出ない。

## CVAカメラとの合わせ方
1. `wall_ms` で粗く合わせ、2回のうなずき（`nod_detected.peak_wall_ms` と CVAカメラの `nod_detected.min_wall_ms`）で、ずれと時計の進み方の差を直す。
2. うなずきを検出できなかった場合は、CVAの谷と頭部傾きの相互相関で合わせる（解析側）。

手順は `claude/ベクション提示の手順と条件表_20261115.md`（プロジェクト）を参照。

## 0.5.0 で足したもの（推定CVA）

列・キーは追加だけ。0.4.0 までの列は名前も意味も変えていない（`provisionalCva` も残してある）。

### フレームの列（行の最後に追加）
| 列 | 中身 |
|---|---|
| `focalPx`、`focalSource` | 焦点距離（px）と出どころ（posture-lab の校正 `posture-lab.cameraCalibration.v1` があればそれ、なければ画角の仮定） |
| `zFocalCm` | 虹彩径からの距離（cm）= focalPx × 11.7 mm ÷ 虹彩径px ÷ 10 |
| `eyeOffsetXPx`、`eyeOffsetYPx`、`eyeOffsetYCm` | 両眼の中点の、画像中心からのずれ |
| `deviceTiltLRDeg`、`deviceTiltFBDeg` | 端末の傾き（左右、前後 β）。固定で IMU が途切れたら基準時の値 |
| `headInclinationRaw` | その時点の IMU の上向きで求めた頭の傾き（顔の向きの有効範囲の外でも計算） |
| `headInclinationFixedUp` | 基準時の上向きで求めた頭の傾き（固定条件のみ） |
| `upX`、`upY`、`upZ` | IMU の上向きベクトル |
| `eyeOpenMin`、`irisOccluded` | 目の開き、虹彩が隠れているとみなしたか |
| `iris468X`…`iris477Y` | 虹彩の点の画像座標（0〜1） |
| `ipdPx`、`zIpdCm` | 瞳孔間距離（px、yaw 補正済み）と、それからの距離 Z（cm） |
| `estDTxCm`、`estDTzCm` | 耳珠の移動量 ΔT（前が正、上が正、cm） |
| `estDhDeg` | 頭の傾きの変化 Δh = h − h₀ |
| `cvaFixed` | ④：atan2(L sin cva0 + ΔT_z, L cos cva0 + ΔT_x) |
| `cvaHand` | ②k：cva0 − k × Δh |
| `cvaTilt` | ②：cva0 − Δh |
| `cvaEst`、`estMode` | 判定に使う側（`fixed` なら `cvaFixed`、`hand` なら `cvaHand`） |
| `cvaEstSmooth` | 直前 0.5 秒の `cvaEst` の中央値 |
| `cvaDelta` | `cvaEstSmooth − cva0`。V2 の判定に使う値 |
| `v2Metric` | その記録で V2 の判定に使った値（`cva`／`head`、V2 以外は空） |

推定の基準が無いとき、虹彩が隠れているときなどは、推定の列は空になる。

### `meta.estimate`
`version`（`E-20261208`）、定数（`k`、`rBackCm` = 8、`rDownCm` = 1、`smoothSec` = 0.5 など）、`mode`（`fixed`／`hand`）、`Lcm`、`LEntered`（L を入力したか。false なら 15 cm）、`cva0Deg`（50）、`cva0Source`（`fixed value (not measured)`）、`hColumn`（h に使った列）、`baseline`（`h0`、`beta0`、`Z0`、`y0`、`ipdMm`、`kIpd`、`focalPx`、`frames`、`ipdFrames`、`source` = `button_baseline`、`ok`）、`focal`、`irisOcclusion`、`columns`（各列の式）。

cva0 は実測ではなく仮の値なので、`cvaFixed`・`cvaHand` の絶対値は実際の CVA ではない。解析では CVAカメラの記録の値で計算し直す。

### `meta.baseline`
記録時間が 5 秒になり、`up`（基準時の上向き）、`eyeOpenMinMedian`、`est`（推定の基準。`meta.estimate.baseline` と同じ）が増えた。

### `meta.experiment`
| キー | 中身 |
|---|---|
| `v2Metric` | 実際に判定に使った値（`cva`／`head`） |
| `v2Rule` | `{requested, fallback, onDeg, offDeg, holdSeconds, cva0Deg, headThresholdDeg}`。`onDeg`（既定 −10）以下が `holdSeconds` 続くと提示、`offDeg`（既定 −5）より上で終了。`fallback` は推定の基準が無く頭の傾きに切り替えたときの理由 |
| `config.v1Set` | `full`（20試行）／`short`（12試行：形3×等速・加速（前進）6、後退（等速）3、静止 3） |
| `config.v2Metric`、`cvaOn`、`cvaOff`、`estL`、`estK` | 設定画面の値 |

イベント `stimulus_start` に `trigger`（`cva`／`head`）が増えた。`stimulus_start` の `t` は 0.4.0 以前から常に 0 なので、開始時刻は `startRequestedAt` か `wall_ms` を使う。

## 0.6.0 で足したもの（説明・練習・プリセット・ラテン方格）

列・キーは追加だけ。

### フレームの列
| 列 | 中身 |
|---|---|
| `experimentStage` | `ready`／`intro`（説明）／`demo`（見本）／`practice`（練習）／`check`（確認）／`main`（本番） |
| `practice` | 練習の間（試行の前後の準備・休止も含む）は `true` |

`experimentPhase` に `intro`、`demo`、`check` が増えた。練習の試行の `trialId` は `practice_1`（動く）、`practice_2`（静止）。本番の試行の番号は 1 から。

### イベント
全てのイベントに `experimentStage` と `practice` が付く。

| type | 主なキー | 意味 |
|---|---|---|
| `instruction_page` | `instructionId`、`page`、`pages` | 説明のページを出した |
| `instruction_page_leave` | `instructionId`、`page`、`durationMs`、`action`（`next`／`back`） | ページを離れた。見ていた時間 |
| `instruction_done` | `instructionId` | その説明の最後のページで「次へ」 |
| `demo_start`／`demo_end` | `presetName`、`presetSource`、`seconds` | 見本（解析には使わない） |
| `practice_start` | `trials` | 練習の開始 |
| `practice_check` | `question`、`answer`（`felt`／`not_felt`／`unsure`）、`label`、`durationMs`、`attempt` | 確認の答え |
| `practice_check_decision` | `decision`（`redo`／`proceed`） | 「よく分からなかった」のあとの実験者の選択 |
| `prelude_end` | `attempts` | 説明〜確認が終わり、本番の同期に進んだ |

`stimulus_start` の `t` は 0.6.0 から実際の時刻（0.5.0 までは常に 0）。プリセットを使う試行の `stimulus_start` には `presetRole`（`main`／`demo`／`v2`）、`presetName`、`presetSource`（`stored`／`builtin`）、`speedAbs`（その形の速さ、°/s または m/s）、`count`、`jitter`、`motionParams`、`practice` が増えた（`density` は null）。`speedFrac` は `speedAbs ÷ プリセットの最大速度`。刺激・回答の事後回答の欄には練習の試行を出さない。

### `meta.experiment`
| キー | 中身 |
|---|---|
| `presets` | `{main, demo, v2}`。それぞれ `{role, name, source, preset}`（`preset` は中身すべて）。`v2.note` は選んだプリセットが無かったとき |
| `latin` | V2 のみ。`{index, order, kinds, source（subjectId／manual）, subjectNumber, rule}` |
| `practiceLog` | `{instructionIds, texts（教示の原文）, demoSeconds, attempts:[{attempt, pages:[{instructionId, page, durationMs, action}], demo, check:{answer, label, durationMs}, decision}]}` |
| `seq` | その回で行った段階（例：`pages:I-20261209`、`demo`、`practice`、`check`） |
| `config.practice`、`v2Intro`、`latinOrder`、`v2Preset`、`speakIntro` | 設定画面の値 |

### プリセットの形式（`S-20261209`）
`mode`、`dir`、`hub`、`R`、`speeds`（形ごとの速さ：`drum`・`wheel` °/s、`stream` m/s）、`max`（% の 100% にあたる値）、`motion`、`motionParams`（`accelStart` 0〜1、`accelSec`、`reverseSec`、`oscPeriod`）、`jitter`（`axis` none／vertical／horizontal、`ampCm`、`periodSec`）、`count`（見える範囲のドット数）、`dotSize`、`layout`、`shape`、`near`、`far`、`depthFade`、`depthSize`、`fov`、`clearing`、`blend`（difference／normal）、`text`（`show`、`sizePx`）。端末内の保存先は localStorage の `posture-vection-lab.presets.v1`。

## 0.7.0 で足したもの（V1 28 試行・画面の量）

列・キーは追加だけ。

### フレームの列
| 列 | 中身 |
|---|---|
| `stimulusStyle` | 提示のしかた `appear`（出現）／`onset`（動き出し）。28 試行の V1 とその練習のみ |
| `stimulusAmount` | 量 `low`／`high` |
| `stimulusDirLevel` | 向き `fall`（前に倒れる・ストリームは広がる）／`rise`（起き上がる・縮む） |
| `screenDots` | 直前の描画で画面に写っていた粒の数（粒を出していない段階は空） |
| `screenCoveragePct` | 被覆率（%）＝ Σπr² ÷ 画面の面積 × 100 |
| `screenMeanSpeedDegS` | 平均の速さ（°/s）＝ 平均の px/s ÷ px/cm ÷ 視距離 cm × 180/π |
| `screenFlow` | 流量 ＝ 被覆率（%）× 平均の速さ（°/s） |

`experimentPhase` に `question`（質問）、`break`（休憩）が増えた。

### イベント
| type | 主なキー | 意味 |
|---|---|---|
| `stimulus_start` | 追加：`style`、`amount`、`dirLevel`、`dirLevelLabel`、`onsetSec`、`isStatic`、`count`（その試行の粒の数の設定） | 28 試行の V1。`dir` はアプリが向きから決めた符号 |
| `stimulus_end` | 追加：`screen` `{frames, dotsMean, coveragePctMean, meanSpeedDegSMean, flowMean, steadyFrames, steadyDotsMean, steadyCoveragePctMean, steadyMeanSpeedDegSMean}` | 提示中の画面の量の平均。steady は動き出しの加速が終わったあと |
| `presentation_sample` | 追加：`screen` `{dots, coveragePct, meanSpeedPxS, meanSpeedDegS, flow}` | 1 秒ごと |
| `question_answer` | `question`（`q1`／`q2`）、`value`、`trialId` | 質問のボタンを押した（押し直しも記録） |
| `trial_questions` | `questionsId`（`Q-20261209`）、`trialId`、`label`、`q1`、`q2`、`q1Ms`、`q2Ms`、`timedOut`、`q2Text` | 質問の確定。答えなしは null |
| `break_start`／`break_end` | `afterTrial`、`seconds`／`value`、`decision` | 14 試行目のあとの休憩 |
| `sickness_rating` | `value`（0〜10）、`question`、`durationMs` | 気分の悪さ |
| `sickness_decision` | `decision`（`continue`／`stop`）、`value` | 7 以上のときの実験者の選択。`stop` なら `experiment_end.reason = sickness_stop` |

28 試行の V1 のラベル：`<パターン>_<fall|rise>_<low|high>_<appear|onset>`（例 `wheel_rise_low_onset`）、静止は `static_<appear|onset>_<low|high>`。旧い組み方のラベルは変えていない。

### `meta.experiment`
| キー | 中身 |
|---|---|
| `v1Design` | 28 試行のとき：要因と水準、静止対照、順番の決まり、`stimSeconds`、`onsetSec`、`questions`（文と選択肢）、`break` |
| `answers` | 試行ごとの質問の答え（`trial_questions` と同じ中身、`practice` 付き） |
| `sickness` | `{value, valueMs, decision, shownAt}` |
| `config.v1Set` | `v28`（既定）／`full`／`short` |
| `config.onsetSec` | 動き出しの加速の時間（秒） |

### プリセットに足したもの
`counts`（パターンごとの `{low, high}`）、`drumRadius`、`drumLength`（m）、`pxPerCm`、`viewDistCm`。`count` は旧版との互換のために残す（0.6.0 のプリセットを読むとき、`count` を「多め」、その半分を「少なめ」にする）。

## 0.8.0 で足したもの（V2 の単独実施・品質の要約）

- イベント `task_answer`：`rtMs`（問題を出してから押すまで）、`block`、`blockIndex`、`duringStim`、`stage` を追加。問題の `shownAt` も入る
- イベント `block_end`：`task`（`answers`、`correct`、`meanRtMs`、`stimAnswers`、`stimCorrect`、`stimMeanRtMs`）。V2 のときだけ
- イベント `post_questions_shown`、`post_answer`、`post_questions`（`questionsId` = Q-20261210-V2、`noticed` = yes／no／unsure、`noticedLabel`、`sickness` 0〜10、`noticedMs`、`sicknessMs`、`texts`）
- イベント `quality_summary`、`meta.qualitySummary`：`durationSec`、`cameraFrames`、`cameraFpsMean`、`faceLostPct`、`faceInvalidFramePct`、`imuSamples`、`imuGapTotalSec`、`imuMaxGapMs`、`imuInvalidFramePct`、`drawFrames`、`drawFpsMean`、`drawFramesOver25msPct`、`drawFramesOver50msPct`、`drawMaxGapMs`、`rules`
- `meta.experiment.v2Design`：`v1Participated`（yes／no）、`device`、`metric`、`task`、`preset`（name、source、mode、dir、dirLevel、amount、style、onsetSec）、ブロックと提示のしかたの説明
- `meta.experiment.taskSummary`（ブロックごと）、`meta.experiment.postAnswers`、`meta.experiment.drawStat`
- `meta.online`：オンライン版のための欄（0.8.0 では常に null）
- V2 の `stimulus_start`：`style`、`amount`、`onsetSec`、`isStatic` が入る（V1 の 28 試行と同じ欄）
- プリセット：`amount`（low／high）、`style`（appear／onset）、`onsetSec`。役割 `roles.v2`（V2 用）
- 設定 `v2Intro` の意味：`v2only` = V1 への参加あり、`full` = なし（空は不可）

## 0.9.0 で足したもの
- `meta.setup`（と `meta.baseline.setup`）：端末の条件が「固定」のとき、基準姿勢の 5 秒の設置の値。手持ちでは `null`。
  - `purpose`：`v1_stand`（V1）／`stand`（ほかのモード）。`version`：`S-20261212`
  - `targets`：`fbDeg`（40）、`lrDeg`（0）、`distanceCm`（35）、`tiltTolDeg`（2）、`eyeTolCm`（2）、`distanceTolCm`（2）
  - `tiltFBDeg`・`tiltLRDeg`・`eyeOffsetYCm`・`distanceCm`：5 秒の中央値。`distanceSource`：`zFocalCm` か `zIpdCm`（基準の前なので通常は `zFocalCm`）
  - `irisOccludedPct`：虹彩が隠れていたフレームの割合（%）
  - `fbOK`・`lrOK`・`eyeOK`・`distanceOK`・`irisOK`：中央値が許容内か（`irisOK` は隠れが 50% 未満）
  - `passedAtStart`：基準姿勢を始めたときに「設置 OK」だったか。`liveAtStart`：そのときの表示の値と判定

## 0.9.4 で足したもの（フレームの列、行の最後）
- `imuSource`：上向きを何から求めたか。`orientation`（方向）／`motion`（加速度の重力成分、予備の経路）／null
- `motionAgeMs`：加速度の値の古さ（ms）
- `gravitySign`・`gravitySignSource`：重力の符号と、その決め方（`orientation`＝方向に合わせた／`portrait-assumption`＝縦向き・上が上と仮定）
- `imuValid` は、方向か予備の経路のどちらかが使えれば true（0.9.3 までは方向だけ）。`upX`・`upY`・`upZ` も予備の経路の値が入る


## 0.10.0 で足したもの（V1 v20）
消した列・キーはない。`config.v1Set` に `v20`（既定）が加わった。v20 の記録では `run.v28`（meta.experiment.v28）も true（提示 → 質問の流れが同じため）。

| 場所 | キー | 中身 |
|---|---|---|
| `meta.experiment` | `v1`・`v20` | V1 か、v20 か |
| | `v1Design` | `set: 'v20'`、条件の組み方・順番の決まり・質問の文（`questions`）・説明の ID |
| | `equalize` | 画面上の量をそろえた結果：`version`（E-20261213）、`size`（計算した範囲 px）、`seed`、`targets`（`screenDots`・`screenSpeedDegS`・`dotMaxPx`）、`results[パターン][量]` ＝ `{count, speed, dots, coveragePct, meanSpeedDegS, iterations, ok, target}`、`coverageRatio`（同じ量での被覆率の最大 ÷ 最小）、`allOk` |
| | `passages` | 文章集 `{id: 'R-20261213', file}` |
| | `questionsV20` | 質問の文と選択肢（原文のまま） |
| | `sicknessFinal` | 最後の気分の悪さ `{value, valueMs, decision, when: 'final'}` |
| | `breakAfter` | 休憩の位置（v20 は 10） |
| | `plan[].pattern`・`plan[].passageId` | パターン（`wheelT` ＝ ホイール上部、`wheelB` ＝ 下部、`drum`、`stream`）と、その試行の文章の ID |
| イベント `stimulus_start` | `trialIndex` | 何試行目か（1 から。練習は null） |
| | `pattern`・`passageId` | 上と同じ |
| | `equalized` | その試行の `{count, speed, targetDots, targetSpeedDegS}` |
| イベント `stimulus_end` | `faceLostPct` | その試行の間、irisValid が偽か、フレームが 250 ms 以上来なかった時間の割合（%） |
| | `pitchMin`・`pitchMax`・`pitchMedian` | その試行の間のカメラ基準の pitch（°） |
| | `faceFrames`・`trialIndex`・`feltPressed` | フレーム数、何試行目か、提示中に「感じた」を押したか |
| イベント `trial_questions`（v20） | `questionsId` | `Q-20261213` |
| | `presence` | `pressed`／`felt_not_pressed`／`after`／`none`（`presenceLabel` に文） |
| | `prefilled` | 「押した」を選んだ状態で出したか |
| | `directions` | 配列：`pitch_forward`（前に倒れる）、`pitch_backward`（後ろに倒れる）、`forward`、`backward`、`up`、`down`、`other`（`directionLabels` に文）。`presence = none` なら空 |
| | `strength`・`interference` | 0〜10。`presence = none` なら `strength = 0` |
| | `presenceMs`・`directionsMs`・`strengthMs`・`interferenceMs`・`doneMs` | 質問を出してから押すまで（ms）。`q1`・`q2` は null、`timedOut` は false |
| イベント | `passage_shown` | `{passageId, passagesId}`。文章を切り替えたとき |
| | `equalize` | `meta.experiment.equalize` と同じ |
| | `sickness_rating` | `when`（`break`／`final`）を追加。`final_sickness_start`・`final_sickness_end` |
| | `break_start` | `remaining`（残りの試行数） |
| | `stop_requested`・`stop_cancelled` | 右上の「中止」を押した・続けた |

V1 では pitch の範囲で試行を打ち切らないので、`stimulus_end.cause` は通常 `duration`。顔・IMU が取れない間も粒は動き続け、`stimulusPaused` は false のまま（記録の質は `faceLostPct` で判断する）。


## 0.10.1
記録の形は 0.10.0 と同じ（iPhone で隠れた欄の値が戻る誤りを直しただけ）。

## 0.10.2 で変えたもの（質問 Q-20261214・案内）
`trial_questions` の `questionsId` が `Q-20261214` の記録は、次のキーになる（Q-20261213 の `directions`・`directionLabels`・`directionsMs`・`prefilled` は出さない）。

| キー | 中身 |
|---|---|
| `presence` | `pressed`（提示中に「感じた」を押した。1 問目は出さない）／`during`（見ている間にあった）／`after`（終わってからあった）／`none`（なかった） |
| `presenceAsked` | 1 問目を出したか（`pressed` なら false） |
| `direction` | `forward`（前の方へ）／`backward`（後ろの方へ）／`vertical`（上か下へ）／`unsure`（分からない・途中で変わった）。`none` なら null。`directionLabel` に文 |
| `strength`・`interference` | 0〜10。`none` なら `strength = 0` |
| `presenceMs`・`directionMs`・`strengthMs`・`interferenceMs`・`doneMs` | 質問を出してから押すまで（ms）。選び直したときは最後に押した時刻 |
| `backCount` | 「戻る」を押した回数 |
| `questionsShown` | 出した問いの数（3／2／4） |

Q-20261213 との対応：`felt_not_pressed` → `during`。向きの 7 択 → 4 択（`pitch_forward`・`forward` → `forward`、`pitch_backward`・`backward` → `backward`、`up`・`down` → `vertical`、`other` → `unsure`。複数選んでいた場合は対応しない）。

| 場所 | キー | 中身 |
|---|---|---|
| `meta.experiment` | `questionsV20` | Q-20261214 の質問・選択肢・端の言葉（原文）と決まり（キー名は 0.10.0 のまま） |
| | `guides` | 押さずに進む案内の文と秒数：`practice_start`（4 秒）、`practice_end`（3 秒）、`pre_start`（5 秒）、`main_start`（3 秒） |
| イベント | `guide_shown` | `{guide, text, seconds}`。`phase = guide` の間に出す |
| | `question_back` | 「戻る」を押した `{to, trialId}` |
| 説明 | `I-20261214` | 4 ページ目の文を直した版 |

プリセットの `dotMaxPx` の既定は 1.25（px）。

## 0.10.3（質問 Q-20261214b）
`direction` の `vertical`（上か下へ）を `up`（上へ）と `down`（下へ）に分けた。ほかのキーは Q-20261214 と同じ。Q-20261214 と合わせて扱うときは `up`・`down` → `vertical`。Q-20261213 の 7 択からは `up` → `up`、`down` → `down`。

## 0.10.4
プリセットに `dotMaxPxDrum`（ドラムだけの粒の半径の上限、px、既定 1）を足した。`meta.experiment.equalize.targets` にも `dotMaxPxDrum` を入れる。

## 0.11.0
| 場所 | キー | 中身 |
|---|---|---|
| `stimulus_start` | `presetHash` | その試行で使ったプリセットの中身（名前・保存時刻を除く）から作った識別子（`S-` ＋ 16 進 8 桁、キーを並べ替えた JSON の FNV-1a 32 bit）。同じ値なら同じ刺激の設定 |
| | `cfgHash` | その試行で実際に描いた設定（そろえた粒の数・粒の上限・形・向きなどを含む）から作った識別子 |
| `meta.experiment` | `presetHashes` | 役割（main・demo・v2）ごとのプリセットの識別子 |
| `meta.experiment.equalize.results[パターン][量]` | `meanRadiusPx` | 画面上の粒の平均の半径（px） |
| プリセット | `drumRadius`・`drumLength` | 既定 5 m・20 m（0.10.4 までは 1.5 m・8 m） |
| | `dotMaxPxDrum` | 既定 null（全体の `dotMaxPx` と同じ） |

- Q-20261214 と Q-20261214b の対応は「0.10.3（質問 Q-20261214b）」のとおり（`up`・`down` → `vertical`）
- 回が終わると、押さなくても JSON・計測 CSV・イベント CSV のダウンロードを始める（中身は今までと同じ）
