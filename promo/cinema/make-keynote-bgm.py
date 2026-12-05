#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Obsidian Prism Desktop — 124 BPM Keynote 科技电子配乐与转场音效合成器
基于 numpy 向量化合成 48kHz / 16-bit 立体声 WAV（总长 52.30 秒，27 小节 @ 124 BPM）：
- 0.00–15.48s (Bar 0–8)：蓄力琶音 + 轻脆电子滴答 + 4.10s 折射晶莹和弦 + 13.5–15.48s 上升 Sweep
- 15.48–46.45s (Bar 8–24)：Bar 8 准点 Drop，四拍底鼓侧链 + 电子 Clap + 八度合成器 Bass + 晶莹主旋律 + 节拍转场 Swooshes
- 46.45–52.26s (Bar 24–27)：收束留白极光 Pad + 48.80s 终场 Logo 低频脉冲
"""

import os
import wave
import numpy as np

SR = 48000
BPM = 124.0
BEAT = 60.0 / BPM         # 0.4838709677s
BAR = BEAT * 4.0          # 1.9354838710s
TOTAL_BARS = 27
DURATION = 52.30


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def synth_keynote_bgm(out_path: str) -> None:
    n_samples = int(DURATION * SR)
    t = np.arange(n_samples, dtype=np.float64) / SR
    l_buf = np.zeros(n_samples, dtype=np.float64)
    r_buf = np.zeros(n_samples, dtype=np.float64)

    # 现代科技感进行：F#m9 -> Dmaj7 -> Aadd9 -> E6 (MIDI)
    chords = [
        (42, [54, 61, 64, 68, 73]),  # F#m9
        (38, [50, 57, 61, 66, 69]),  # Dmaj7
        (45, [57, 64, 68, 71, 76]),  # Aadd9
        (40, [52, 59, 64, 68, 73]),  # E6
    ]

    rng = np.random.default_rng(20261205)

    # ------------------------------------------------------------------
    # 1. 温暖宽声场 Pad（全曲衬底 + 结尾留白高亮）
    # ------------------------------------------------------------------
    pad_l = np.zeros(n_samples, dtype=np.float64)
    pad_r = np.zeros(n_samples, dtype=np.float64)
    for b in range(TOTAL_BARS):
        t0 = b * BAR
        t1 = min(DURATION, (b + 1) * BAR)
        i0 = int(t0 * SR)
        i1 = int(t1 * SR)
        if i1 <= i0:
            continue
        seg_t = t[i0:i1] - t0
        seg_len = i1 - i0
        _, notes = chords[b % len(chords)]

        # 小节淡入淡出避免和弦跳音
        fade_len = min(int(0.14 * SR), seg_len // 3)
        bar_env = np.ones(seg_len, dtype=np.float64)
        bar_env[:fade_len] = np.linspace(0.0, 1.0, fade_len)
        bar_env[-fade_len:] = np.linspace(1.0, 0.0, fade_len)

        acc_l = np.zeros(seg_len, dtype=np.float64)
        acc_r = np.zeros(seg_len, dtype=np.float64)
        for idx, n in enumerate(notes[:4]):
            f = midi_to_hz(n)
            det = 1.0025 if idx % 2 == 0 else 0.9975
            acc_l += 0.65 * np.sin(2.0 * np.pi * f * seg_t) + 0.18 * np.sin(2.0 * np.pi * f * 2.0 * seg_t)
            acc_r += 0.65 * np.sin(2.0 * np.pi * (f * det) * seg_t) + 0.18 * np.sin(2.0 * np.pi * (f * det * 2.0) * seg_t)

        gain = 0.048 if b < 8 else (0.062 if b < 24 else 0.072)
        pad_l[i0:i1] += acc_l * bar_env * gain
        pad_r[i0:i1] += acc_r * bar_env * gain

    # ------------------------------------------------------------------
    # 2. 16 分音符棱镜合成器拨弦琶音（0.00s -> 46.45s，随段落打开亮度）
    # ------------------------------------------------------------------
    step_16 = BEAT / 4.0
    total_steps = int(46.45 / step_16)
    arp_pattern = [0, 2, 4, 3, 1, 4, 2, 3, 0, 4, 3, 2, 4, 1, 3, 2]
    for s in range(total_steps):
        ts = s * step_16
        b_idx = int(ts / BAR)
        _, notes = chords[b_idx % len(chords)]
        m = notes[arp_pattern[s % 16]] + (12 if (s % 8 in (2, 6) and b_idx >= 8) else 0)
        f = midi_to_hz(m)

        # 蓄力段亮度渐开，Drop 后更清亮
        bright = 0.25 + 0.55 * min(1.0, ts / 15.48) if ts < 15.48 else 0.92
        note_dur = 0.22 if ts < 15.48 else 0.28
        i0 = int(ts * SR)
        n_n = min(int(note_dur * SR), n_samples - i0)
        if n_n <= 0:
            continue
        dt = np.arange(n_n, dtype=np.float64) / SR
        decay = 16.0 - 5.0 * bright
        env = (1.0 - np.exp(-dt * 420.0)) * np.exp(-dt * decay)
        tone = (
            0.70 * np.sin(2.0 * np.pi * f * dt)
            + 0.24 * bright * np.sin(2.0 * np.pi * f * 2.0 * dt)
            + 0.10 * bright * np.sin(2.0 * np.pi * f * 3.0 * dt)
        ) * env

        accent = 1.0 if (s % 4 == 0) else 0.68
        amp = (0.042 + 0.032 * bright) * accent
        pan = 0.38 * np.sin(s * 0.72)
        l_buf[i0:i0 + n_n] += tone * amp * (1.0 - max(0.0, pan))
        r_buf[i0:i0 + n_n] += tone * amp * (1.0 + min(0.0, pan))

    # ------------------------------------------------------------------
    # 3. 124 BPM Drop 节奏鼓组 + Bassline (Bar 8 -> Bar 24, 即 15.48s -> 46.45s)
    # ------------------------------------------------------------------
    duck_env = np.ones(n_samples, dtype=np.float64)  # 侧链抽吸包络（让 Pad/Bass 随底鼓呼吸）
    total_beats = int(46.45 / BEAT)
    for beat_i in range(total_beats):
        tb = beat_i * BEAT
        bar_i = beat_i // 4
        beat_in_bar = beat_i % 4
        i0 = int(tb * SR)

        # 轻盈蓄力滴答（Bar 4..7）
        if 4 <= bar_i < 8:
            n_h = min(int(0.055 * SR), n_samples - i0)
            if n_h > 0:
                dt = np.arange(n_n if False else n_h, dtype=np.float64) / SR
                hat = rng.standard_normal(n_h) * np.exp(-dt * 95.0) * 0.035
                l_buf[i0:i0 + n_h] += hat
                r_buf[i0:i0 + n_h] += hat

        if bar_i < 8:
            continue

        # 强劲紧凑 Tech-House 四拍底鼓 Kick
        k_n = min(int(0.24 * SR), n_samples - i0)
        if k_n > 0:
            dt = np.arange(k_n, dtype=np.float64) / SR
            f_k = 48.0 + 135.0 * np.exp(-dt * 38.0)
            phase = 2.0 * np.pi * np.cumsum(f_k) / SR
            k_env = np.exp(-dt * 14.5) * (1.0 - np.exp(-dt * 650.0))
            click = np.sin(2.0 * np.pi * 1650.0 * dt) * np.exp(-dt * 240.0) * 0.25
            kick = (np.sin(phase) * k_env + click) * 0.34
            l_buf[i0:i0 + k_n] += kick
            r_buf[i0:i0 + k_n] += kick

            # 侧链压缩坑
            d_n = min(int(0.28 * SR), n_samples - i0)
            ddt = np.arange(d_n, dtype=np.float64) / SR
            duck = 1.0 - 0.58 * np.exp(-ddt * 14.0)
            duck_env[i0:i0 + d_n] = np.minimum(duck_env[i0:i0 + d_n], duck)

        # 2/4 拍清脆电子拍手 Clap
        if beat_in_bar in (1, 3):
            c_n = min(int(0.18 * SR), n_samples - i0)
            if c_n > 0:
                dt = np.arange(c_n, dtype=np.float64) / SR
                nz = rng.standard_normal(c_n)
                # 轻度高通近似（一阶差分）突出脆度
                nz_hp = np.diff(nz, prepend=0.0)
                c_env = np.exp(-dt * 28.0) * (1.0 + 0.5 * np.exp(-((dt - 0.012) * 180.0) ** 2))
                clap = nz_hp * c_env * 0.14
                l_buf[i0:i0 + c_n] += clap * 0.96
                r_buf[i0:i0 + c_n] += clap * 1.04

        # 反拍切分开放 Hi-Hat（每半拍 +0.5*BEAT）
        off_i = int((tb + BEAT * 0.5) * SR)
        h_n = min(int(0.11 * SR), n_samples - off_i)
        if h_n > 0:
            dt = np.arange(h_n, dtype=np.float64) / SR
            nz = np.diff(rng.standard_normal(h_n), prepend=0.0)
            hat = nz * np.exp(-dt * 36.0) * 0.085
            l_buf[off_i:off_i + h_n] += hat * 1.05
            r_buf[off_i:off_i + h_n] += hat * 0.95

        # 弹性八度合成器 Bassline（正反拍交替脉冲）
        root_m, _ = chords[bar_i % len(chords)]
        for sub_idx, (off_beat, oct_up, g_b) in enumerate([(0.0, 0, 0.18), (0.5, 12, 0.21), (0.75, 0, 0.13)]):
            bi0 = int((tb + off_beat * BEAT) * SR)
            b_n = min(int(0.17 * SR), n_samples - bi0)
            if b_n > 0:
                dt = np.arange(b_n, dtype=np.float64) / SR
                bf = midi_to_hz(root_m + oct_up)
                b_env = (1.0 - np.exp(-dt * 280.0)) * np.exp(-dt * 12.0)
                wave_b = (
                    0.75 * np.sin(2.0 * np.pi * bf * dt)
                    + 0.25 * np.tanh(1.8 * np.sin(2.0 * np.pi * bf * 2.0 * dt))
                ) * b_env * g_b
                l_buf[bi0:bi0 + b_n] += wave_b
                r_buf[bi0:bi0 + b_n] += wave_b

    # ------------------------------------------------------------------
    # 4. 转场特效音效（白色折射光闪烁、上升 Sweep、终场低频冲击）
    # ------------------------------------------------------------------
    # 13.50s -> 15.48s 蓄力上升 White Noise Sweep
    sw0, sw1 = int(13.50 * SR), int(15.48 * SR)
    sw_len = sw1 - sw0
    if sw_len > 0:
        dt = np.arange(sw_len, dtype=np.float64) / SR
        p = dt / (sw_len / SR)
        sw_nz = np.diff(rng.standard_normal(sw_len), prepend=0.0)
        sweep_tone = np.sin(2.0 * np.pi * np.cumsum(260.0 + 1800.0 * (p ** 2.2)) / SR)
        sw = (sw_nz * 0.08 + sweep_tone * 0.04) * (p ** 2.0)
        l_buf[sw0:sw1] += sw
        r_buf[sw0:sw1] += sw

    # 关键画面卡点处的晶莹/空气脉冲音效
    stingers = [
        (4.10, 1318.5, 0.12),   # 光束折射登场
        (15.48, 880.0, 0.18),   # Drop Logo
        (25.16, 1174.7, 0.11),  # 智能穿透演示
        (30.97, 1046.5, 0.11),  # 165Hz & 液位瓶特写
        (38.71, 1318.5, 0.11),  # 像素塔叠叠乐
        (46.45, 784.0, 0.13),   # 开源免费静默收尾
        (48.80, 659.3, 0.16),   # 终场 Logo 闪耀
    ]
    for st_t, freq, amp in stingers:
        i0 = int(st_t * SR)
        s_n = min(int(1.2 * SR), n_samples - i0)
        if s_n <= 0:
            continue
        dt = np.arange(s_n, dtype=np.float64) / SR
        env = (1.0 - np.exp(-dt * 260.0)) * np.exp(-dt * 4.5)
        bell = (
            0.65 * np.sin(2.0 * np.pi * freq * dt)
            + 0.35 * np.sin(2.0 * np.pi * (freq * 1.5) * dt)
        ) * env * amp
        sub = np.sin(2.0 * np.pi * 55.0 * dt * np.exp(-dt * 2.0)) * np.exp(-dt * 6.0) * (amp * 0.9)
        l_buf[i0:i0 + s_n] += bell * 0.96 + sub
        r_buf[i0:i0 + s_n] += bell * 1.04 + sub

    # 合成总混音（Pad 受底鼓侧链抽吸）
    mix_l = l_buf + pad_l * duck_env
    mix_r = r_buf + pad_r * duck_env

    # 首尾平滑淡入淡出与软限幅防削波
    master = np.ones(n_samples, dtype=np.float64)
    fin = int(0.8 * SR)
    fout = int(2.6 * SR)
    master[:fin] = np.linspace(0.0, 1.0, fin)
    master[-fout:] = np.linspace(1.0, 0.0, fout)

    mix_l = np.tanh(mix_l * master * 1.08) * 0.88
    mix_r = np.tanh(mix_r * master * 1.08) * 0.88

    pcm = np.empty((n_samples, 2), dtype=np.int16)
    pcm[:, 0] = np.clip(mix_l * 32767.0, -32767, 32767).astype(np.int16)
    pcm[:, 1] = np.clip(mix_r * 32767.0, -32767, 32767).astype(np.int16)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


if __name__ == "__main__":
    base = os.path.dirname(os.path.abspath(__file__))
    out_wav = os.path.normpath(os.path.join(base, "..", "output", "keynote-bgm.wav"))
    synth_keynote_bgm(out_wav)
    print(f"KEYNOTE_BGM_OK: {out_wav}")
