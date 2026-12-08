# posture-vection-lab 0.5.0 記録形式（同期・自動提示・推定CVA）

0.4.0 で足したもの。ほかの項目（フレームの列、IMU、基準など）は 0.3.x から変わらない。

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
