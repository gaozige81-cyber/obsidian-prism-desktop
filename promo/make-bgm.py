#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Obsidian Prism Desktop 宣传片原创背景音乐合成器（零外部依赖，纯标准库生成 48kHz 16-bit 立体声 WAV）
风格：黑曜石深空极光氛围电子（Am -> F -> C -> G 柔和铺底和弦 + 棱镜晶莹五声琶音 + 轻柔律动脉冲）
"""

import math
import os
import struct
import wave


def midi_to_hz(note: float) -> float:
    """将 MIDI 音高编号转换为频率（Hz）"""
    return 440.0 * (2.0 ** ((note - 69.0) / 12.0))


def build_bgm(out_path: str, duration_sec: float = 42.0, sample_rate: int = 48000) -> None:
    """合成立体声黑曜石氛围配乐并写出标准 WAV 文件"""
    total_samples = int(duration_sec * sample_rate)
    bpm = 104.0
    beat_sec = 60.0 / bpm
    bar_sec = beat_sec * 4.0  # 每小节约 2.307 秒

    # 四小节轮转和弦：Am7 -> Fmaj7 -> Cmaj7 -> G6
    chords = [
        (45, [57, 60, 64, 67, 72]),  # Am7
        (41, [53, 57, 60, 64, 69]),  # Fmaj7
        (48, [60, 64, 67, 71, 76]),  # Cmaj7
        (43, [55, 59, 62, 67, 74]),  # G6
    ]

    # 预先生成左/右声道累加缓冲
    left = [0.0] * total_samples
    right = [0.0] * total_samples

    # 预计算和弦与主旋律时间表以加速渲染
    arp_step_sec = beat_sec / 2.0  # 八分音符晶莹琶音
    step_count = int(duration_sec / arp_step_sec)

    # 1. 叠加每个八分音符的晶莹棱镜拨弦（Pluck/Bell）与轻量鼓点脉冲
    for s_idx in range(step_count):
        t0 = s_idx * arp_step_sec
        bar_idx = int(t0 / bar_sec) % len(chords)
        bass_midi, notes = chords[bar_idx]
        # 高音五声交错走向营造玻璃折射感
        note_midi = notes[(s_idx * 2 + (s_idx // 4)) % len(notes)] + (12 if s_idx % 4 == 2 else 0)
        freq = midi_to_hz(note_midi)

        # 前 3 秒柔和引入琶音，中间饱满，结尾留余韵
        arp_gain = 0.085
        if t0 < 2.2:
            arp_gain *= max(0.25, t0 / 2.2)
        if t0 > duration_sec - 4.0:
            arp_gain *= max(0.0, (duration_sec - t0) / 4.0)

        pan = 0.35 * math.sin(s_idx * 0.9)  # 轻微左右声场摆动
        lg = arp_gain * (1.0 - max(0.0, pan))
        rg = arp_gain * (1.0 + min(0.0, pan))

        n_len = int(min(0.95, duration_sec - t0) * sample_rate)
        start_i = int(t0 * sample_rate)
        for j in range(n_len):
            dt = j / sample_rate
            env = (1.0 - math.exp(-dt * 120.0)) * math.exp(-dt * 4.2)
            tone = (
                0.68 * math.sin(2.0 * math.pi * freq * dt)
                + 0.24 * math.sin(2.0 * math.pi * (freq * 2.0) * dt)
                + 0.08 * math.sin(2.0 * math.pi * (freq * 3.01) * dt)
            ) * env
            idx = start_i + j
            left[idx] += tone * lg
            right[idx] += tone * rg

        # 每 2 拍（偶数 step）加入一次极柔和深沉的低频律动脉冲
        if s_idx % 2 == 0 and 3.5 <= t0 <= duration_sec - 3.0:
            k_len = int(min(0.26, duration_sec - t0) * sample_rate)
            for j in range(k_len):
                dt = j / sample_rate
                f_drop = 46.0 + 78.0 * math.exp(-dt * 28.0)
                k_env = math.exp(-dt * 14.0) * (1.0 - math.exp(-dt * 180.0))
                kick = math.sin(2.0 * math.pi * f_drop * dt) * k_env * 0.17
                idx = start_i + j
                left[idx] += kick
                right[idx] += kick

    # 2. 叠加温暖铺底 Pad + 次低音贝斯 + 全局首尾淡入淡出
    pad_base_amp = 0.055
    bass_amp = 0.14
    fade_in = 1.6
    fade_out = 2.8

    for i in range(total_samples):
        t = i / sample_rate
        bar_pos = t / bar_sec
        bar_idx = int(bar_pos) % len(chords)
        frac = bar_pos - int(bar_pos)
        bass_midi, notes = chords[bar_idx]

        # 小节边界 0.18s 平滑过渡避免和弦切换跳变
        bar_env = 1.0
        if frac < 0.08:
            bar_env = frac / 0.08
        elif frac > 0.92:
            bar_env = (1.0 - frac) / 0.08
        bar_env = 0.35 + 0.65 * bar_env

        # 暖厚失谐双声道 Pad
        p_l = 0.0
        p_r = 0.0
        for idx_n, m in enumerate(notes[:4]):
            f = midi_to_hz(m)
            detune = 1.0 + (0.0022 if idx_n % 2 == 0 else -0.0022)
            p_l += math.sin(2.0 * math.pi * f * t)
            p_r += math.sin(2.0 * math.pi * (f * detune) * t)

        bf = midi_to_hz(bass_midi)
        bass = (0.78 * math.sin(2.0 * math.pi * bf * t) + 0.22 * math.sin(2.0 * math.pi * bf * 2.0 * t)) * bass_amp * bar_env

        # 全局包络与限幅防削波
        master = 1.0
        if t < fade_in:
            master = t / fade_in
        elif t > duration_sec - fade_out:
            master = max(0.0, (duration_sec - t) / fade_out)

        sl = (left[i] + p_l * pad_base_amp * bar_env + bass) * master
        sr = (right[i] + p_r * pad_base_amp * bar_env + bass) * master
        left[i] = math.tanh(sl * 0.92) * 0.85
        right[i] = math.tanh(sr * 0.92) * 0.85

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for l_val, r_val in zip(left, right):
            li = max(-32767, min(32767, int(l_val * 32767.0)))
            ri = max(-32767, min(32767, int(r_val * 32767.0)))
            frames.extend(struct.pack("<hh", li, ri))
        wf.writeframes(frames)


if __name__ == "__main__":
    script_dir = os.path.dirname(os.path.abspath(__file__))
    target = os.path.join(script_dir, "output", "bgm.wav")
    build_bgm(target, duration_sec=42.0, sample_rate=48000)
    print(f"BGM_OK: {target}")
