# V2 の記録の形式（v2-0.1.0）
1 人 1 つの JSON。`t` はミリ秒で、実際の時刻は `clock.dateNowMs + (t − clock.perfNowMs)`。

- `pid`、`test`（P99 なら true）、`dev`、`order`、`sequence`（条件の順番）、`version`
- `result`：`completed`／`aborted`（中止）／`sickness_stop`／`check_failed:<理由>`／`error`
- `config`：使った設定の全部。`configChanged`：はじめの値と違う項目
- `device`：ブラウザ、機種（分かる端末だけ）、画面、カメラ、`focalPx`（**校正していない仮の値**。`focalSource` に明記）
- `baselines[]`：`block`（−1 は練習）、`h0`、`spreadDeg`（10〜90% の幅）、フレーム数
- `blocks[]`：条件、`h0`、`counts`（判定の回数。相対・絶対）、`taskSec`、`questions`（`noticed`・`selfMotion`・`interference`・`sickness`）
- `answers[]`：問題の番号、組、`borrowed`（ほかの組から借りた）、`order`（表示した並び。元の番号）、`shownAt`・`answeredAt`、`choice`（元の番号）、`correct`。時間切れは `choice` が null
- `reading[]`：問題が切れたあとに出した文章
- `survey`：`ranking`（よかった順）、`rankingUnsure`、`grip`、`glasses`、`free`
- `events[]`：`judge_start`・`judge_end`（`method` が rel／abs、`active` は刺激に使ったほう、`reason` は recovered／max）、`stim_start`・`stim_end`、`baseline`、`lost_start`・`lost_end`、`page_hidden`・`page_visible`、`questions_exhausted`、`abort` など
- `frames[]`：`frameColumns` の順の配列。角度は度
  - `h`（そのフレームの値）、`hSmooth`、`dh`（`hSmooth` − 基準）、`pitch`・`yaw`・`roll`、`tiltFB`・`tiltLR`、`face`、`faceValid`、`imu`（0 なし／1 方向／2 加速度）
  - `relOver`・`absOver`：そのフレームで角度を超えているか（見失いは null）。`relOn`・`absOn`：続いた時間や休みも入れた判定（課題の間だけ）
  - `shown`（帯か動く刺激を出しているか）、`moving`、`phase`（`phases` の番号）、`block`、`irisPx`、`ipdPx`（yaw の補正なし）、`inferenceMs`
