# V2 の記録の形式（v2-0.2.0）
1 人 1 つの JSON。`t` はミリ秒で、実際の時刻は `clock.dateNowMs + (t − clock.perfNowMs)`。

- `pid`、`test`（P99 なら true）、`dev`、`order`、`sequence`（条件の順番）、`version`
- `result`：`completed`／`aborted`（中止）／`sickness_stop`／`check_failed:<理由>`／`error`／`interrupted`（途中で閉じ、あとで取り出した記録。`recoveredAt` つき）
- `config`：使った設定の全部。`configChanged`：はじめの値と違う項目
- `device`：ブラウザ、機種（分かる端末だけ）、画面、カメラ、`focalPx`（**校正していない仮の値**。`focalSource` に明記）
- `baselines[]`：`block`（−1 は練習）、`h0`、`spreadDeg`（10〜90% の幅）、フレーム数。0.2.0 から `uprightDeg`（スマホが水平から何度立っているか）、`waitSec`（満たした状態が始まるまで）、`totalSec`（基準が取れるまで）、使った条件（`baseTiltMinDeg`・`baseHeadMaxDeg`）。`attempt` は常に 1
- `blocks[]`：条件、`h0`、`counts`（判定の回数。相対・絶対）、`taskSec`、`questions`（`noticed`・`selfMotion`・`interference`・`sickness`）。0.2.0 から `finishedAll`（全問を解き終えたか）、`finishedAtSec`、`byType`（種類ごとの `shown`・`answered`・`correct`・`accuracy`・`meanMs`・`medianMs`。中止の画面や別のアプリの間の時間も回答時間に入る）
- `answers[]`：問題の番号、組、`type`、`borrowed`（0.2.0 からは常に false）、`order`（表示した並び。元の番号）、`shownAt`・`answeredAt`、`choice`（元の番号）、`correct`。時間切れは `choice` が null
- `reading[]`：0.2.0 からは空（問題が切れたら待機画面）
- `survey`：`ranking`（よかった順）、`rankingUnsure`、`grip`、`glasses`、`free`
- `events[]`：`judge_start`・`judge_end`（`method` が rel／abs、`active` は刺激に使ったほう、`reason` は recovered／max）、`stim_start`・`stim_end`、`baseline`、`lost_start`・`lost_end`、`page_hidden`・`page_visible`、`questions_finished`、`baseline_state`（足りない条件 `missing`）、`submit_blocked`、`stored`・`store_failed`、`abort` など
- `frames[]`：`frameColumns` の順の配列。角度は度
  - `h`（そのフレームの値）、`hSmooth`、`dh`（`hSmooth` − 基準）、`pitch`・`yaw`・`roll`、`tiltFB`・`tiltLR`、`face`、`faceValid`、`imu`（0 なし／1 方向／2 加速度）
  - `relOver`・`absOver`：そのフレームで角度を超えているか（見失いは null）。`relOn`・`absOn`：続いた時間や休みも入れた判定（課題の間だけ）
  - `shown`（帯か動く刺激を出しているか）、`moving`、`phase`（`phases` の番号。0.2.0 で `waiting` を最後に足した）、`block`、`irisPx`、`ipdPx`（yaw の補正なし）、`inferenceMs`
