# V2 の記録の形式（v2-0.8.1）
1 人 1 つの JSON。`t` はミリ秒で、実際の時刻は `clock.dateNowMs + (t − clock.perfNowMs)`。

- `pid`、`test`（P99 なら true）、`dev`、`order`、`sequence`（条件の順番）、`version`
- `consent`（0.8.1 から）：同意の文の版（例 `C-20261225`）。チェックを入れて始めた人だけが記録に残る
- `nickname`・`entry`（0.8.0 から）：入力された名前（`pid` 付きのリンクでは null）。`entry.mode`：open（広く配る入り口。`pid` は自動の番号）／link、`autoPid`、`orderFrom`：lottery（くじ）／url、`returning`：同じ端末で番号を使い回したか（link では null）。くじで決まった順番は、ほかと同じく `order`
- `files`（0.7.0 から）：実際に動いた各ファイルの版（`v2.js`・`config.js` など。`version` と同じになる）。`latest`：サーバーの `version.json` の版（取れなければ null）、`reloads`：古い版が見つかって開き直した回数、`shared`：V1 と共用のファイル（`stimulus2.js` は中の版、`requested` は読み込みに使った番号。比べてはいない）
- `result`：`completed`／`aborted`（中止）／`sickness_stop`／`check_failed:<理由>`／`error`／`interrupted`（途中で閉じ、あとで取り出した記録。`recoveredAt` つき）
- `config`：使った設定の全部。`configChanged`：はじめの値と違う項目
- `device`：0.5.0 から `os`（iPhone の Safari は OS の版を固定の値で名乗ることがあるので、`browser.version` も見る）、`browser`、`imuSource`（`main`：傾きを deviceorientation と加速度の重力成分のどちらから取ったか。`frames`：フレーム数）。ブラウザ（`userAgent`）、機種（分かる端末だけ）、画面、カメラ、`focalPx`（**校正していない仮の値**。`focalSource` に明記）
- `baselines[]`：`block`（−1 は練習）、`h0`、`spreadDeg`（10〜90% の幅）、フレーム数。0.2.0 から `uprightDeg`（スマホが水平から何度立っているか）、`waitSec`（満たした状態が始まるまで）、`totalSec`（基準が取れるまで）、使った条件（`baseTiltMinDeg`・`baseHeadMaxDeg`・`baseSpreadMaxDeg`）。`attempt` は常に 1
- `blocks[]`：条件（0.5.0 から `graded`＝量連動）、0.5.0 から `presented`（出した回数）・`maxLevel`（量連動の最大の段。ほかは null）、`h0`、`counts`（判定の回数。相対・絶対）、`taskSec`、`questions`（`noticed`・`selfMotion`・`interference`・`sickness`。0.6.0 から、`selfMotion` は出現・動き出し・量連動だけで聞き、ほかは null。文も変えた）。0.2.0 から `finishedAll`（全問を解き終えたか）、`finishedAtSec`、`byType`（種類ごとの `shown`・`answered`・`correct`・`accuracy`・`meanMs`・`medianMs`。中止の画面や別のアプリの間の時間も回答時間に入る。予備の問題は入らない）。0.3.0 から `filler`（予備の問題の同じ集計。出なければ null）、0.4.0 から `generatedByType`（その場で作った問題の種類ごと）、`away`（課題の間にページを離れた `count`・`ms`）
- `away`：`count`・`totalMs`・`list[]`（離れた時刻 `t`、戻ったときの `block`・`phase`、`durationMs`）
- `stimulus`：`direction`（rise／fall）、`omegaDegS`（符号つき）、`fit`（V1 の高さ `v1HeightPx`、焦点距離 `focalPx`、見える範囲 `fovHorizontalDeg`）、`levels`（量連動の段ごとの設定の密度。実際の密度は `stim_fit` の `levels`）
- `answers[]`：問題の番号、組、`type`、`borrowed`（0.2.0 からは常に false）、`order`（表示した並び。元の番号）、`shownAt`・`answeredAt`、`choice`（元の番号）、`correct`。時間切れは `choice` が null。0.3.0 から `filler`（true は予備の問題。**条件の比較には使わない**。`q`・`choices`・`answer` つき）。0.4.0 から `generated`（その場で作った問題。`filler` も同じ値）、`kind`（割引・割合・損益・速さ・精算・階差・等比）、`text`
- `reading[]`：0.2.0 からは空（）
- `survey`：`ranking`・`rankingUnsure`（0.5.0 からは常に null）、`grip`、`glasses`、`backrest`（no／sometimes／mostly。0.3.0 から）、`elbow`（同じ 3 つ。0.4.0 から）、`free`。0.5.0 から次も
  - `prompted`（姿勢を直すきっかけ）・`interfering`（じゃま）・`keepUsing`（使い続けてもよい）：`choice`（block／none_apply／not_remember）、`block`、`condition`、`options`（出したカードの条件）、`ms`。1 ブロックで終わったときは null
  - 0.6.0 から `rule`（出るタイミングに何かきまりがあると感じたか。`choice`：yes／midway／no、`text`：どんなきまりか。no のときは null）。選ぶ 3 問に `answeredTimes`（「戻る」で直した分も入れた、答えた回数。値は最後の答え）
  - `relation`（0.5.0 だけ。0.6.0 からは常に null。表示と姿勢の関係に気づいたか。yes／midway／no）、`relationMs`、`notPresented`（一度も出なかったのでカードを出さなかった回）
- `events[]`：`judge_start`・`judge_end`（`method` が rel／abs、`active` は刺激に使ったほう、`reason` は recovered／max）、`seated_confirmed`、`stim_start`・`stim_end`（動く刺激は `direction`・`omegaDegS` つき）、`baseline`、`lost_start`・`lost_end`、`page_hidden`・`page_visible`、`questions_finished`、`baseline_state`（足りない条件 `missing`）、`submit_blocked`、`level`（量連動の段の切り替え。`from`・`level`・`want`）、`survey_answer`、`survey_back`、`stored`・`store_failed`、`abort`、`abort_confirm`（0.3.1 から。中止の確認を出した時刻 `shownAt`、選んだ方 `choice`：continue／abort、`durationMs`）など
- `frames[]`：`frameColumns` の順の配列。角度は度
  - `h`（そのフレームの値）、`hSmooth`、`dh`（`hSmooth` − 基準）、`pitch`・`yaw`・`roll`、`tiltFB`・`tiltLR`、`face`、`faceValid`、`imu`（0 なし／1 方向／2 加速度）
  - `relOver`・`absOver`：そのフレームで角度を超えているか（見失いは null）。`relOn`・`absOn`：続いた時間や休みも入れた判定（課題の間だけ）
  - `shown`（帯か動く刺激を出しているか）、`moving`、`phase`（`phases` の番号。0.2.0 で `waiting`、0.3.0 で `filler` を最後に足した。0.3.0 では `waiting` は出ない）、`block`、`irisPx`、`ipdPx`（yaw の補正なし）、`inferenceMs`
  - 0.5.0 から最後に 3 列（課題の間だけ）：`level`（量連動の段 0・1・2。ほかの条件は null）、`density`（見えている点の密度 /m³。切り替えの間は濃さで重みをつけた平均。見えていなければ 0）、`opacity`（格子の濃さ。見えていなければ 0）
