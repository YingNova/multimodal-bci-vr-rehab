# -*- coding: utf-8 -*-
"""
HNNKMockServer.py —— HybridBCI(华南脑控)科创平台"模拟服务器"
================================================================
用途: 不戴脑电头环、不涂导电膏, 在本机 8000 端口模拟科创平台的 IPC 行为,
      按真实节奏推送多模态在线数据, 让 Unity 端(HNNKBridge.cs)完整开发调试。

推送节奏 (与真实平台在线模式一致):
  attention  每 1 秒     data = 0~100 整数
  blink      事件式      data = "1"  (仅眨眼瞬间发一次)
  gyroscope  每 40 毫秒  data = {focus_x, focus_y, focus_area_*,
                               gyroscope_x(偏航), gyroscope_y(俯仰), gyroscope_z(翻滚)}

帧格式: [4字节大端 payload 长度][UTF-8 JSON]  (与官方 tcp_socket_client.py 相同)

用法:
  python HNNKMockServer.py                     # 键盘交互模拟
  python HNNKMockServer.py --port 8000         # 指定端口
  python HNNKMockServer.py --record session.jsonl   # 同时把推送记录到文件
  python HNNKMockServer.py --replay session.jsonl   # 回放记录文件(真实数据回放)
  python HNNKMockServer.py --replay session.jsonl --loop   # 循环回放

键盘控制 (交互模式):
  b        触发一次眨眼
  1~5      注意力目标档位(20/40/60/80/100), 数值会平滑逼近
  方向键    头动目标: ←→ 偏航(yaw), ↑↓ 俯仰(pitch)
  r        头动回正(所有角度目标归零)
  q        退出
运行环境: 纯标准库, Python 3.7+ (Windows/Linux 通用; 方向键 Windows 下用 WASD 代替)
"""

import argparse
import json
import math
import socket
import struct
import threading
import time

HOST = "0.0.0.0"
ATTENTION_PERIOD = 1.0     # 秒
GYRO_PERIOD = 0.04         # 秒 (40ms, 与平台一致)


def send_json(conn: socket.socket, obj: dict):
    """按平台帧格式发送一条 JSON 消息"""
    payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    conn.sendall(struct.pack(">I", len(payload)) + payload)


class SimState:
    """模拟的'被试状态', 键盘线程修改, 发送线程读取"""

    def __init__(self):
        self.attention_target = 60.0   # 注意力目标值
        self.attention_now = 60.0      # 当前注意力(向目标随机游走)
        self.yaw_target = 0.0          # 偏航目标(度)
        self.pitch_target = 0.0        # 俯仰目标(度)
        self.yaw_now = 0.0
        self.pitch_now = 0.0
        self.roll_now = 0.0
        self.blink_queue = []          # 待发送眨眼事件时间戳
        self.lock = threading.Lock()


def keyboard_thread(state: SimState):
    try:
        import msvcrt  # Windows
        def read_key():
            if msvcrt.kbhit():
                return msvcrt.getch().decode(errors="ignore")
            return None
    except ImportError:  # Linux/macOS
        import select, sys, termios, tty
        fd = sys.stdin.fileno()
        tty.setcbreak(fd)

        def read_key():
            r, _, _ = select.select([sys.stdin], [], [], 0)
            return sys.stdin.read(1) if r else None
        # 忽略未用警告
        _ = (select, sys, termios, tty)

    print("键盘控制: b=眨眼  1~5=注意力档位  ←→/AD=偏航  ↑↓/WS=俯仰  R=回正  Q=退出")
    while True:
        k = read_key()
        if k is None:
            time.sleep(0.02)
            continue
        with state.lock:
            if k in ("b", "B"):
                state.blink_queue.append(time.time())
                print("[sim] blink!")
            elif k in ("1", "2", "3", "4", "5"):
                state.attention_target = 20.0 * int(k)
                print(f"[sim] attention target = {state.attention_target:.0f}")
            elif k in ("a", "A"):  # 左
                state.yaw_target = max(-60.0, state.yaw_target - 10.0)
                print(f"[sim] yaw target = {state.yaw_target:.0f}")
            elif k in ("d", "D"):  # 右
                state.yaw_target = min(60.0, state.yaw_target + 10.0)
                print(f"[sim] yaw target = {state.yaw_target:.0f}")
            elif k in ("w", "W"):  # 抬头
                state.pitch_target = min(45.0, state.pitch_target + 10.0)
                print(f"[sim] pitch target = {state.pitch_target:.0f}")
            elif k in ("s", "S"):  # 低头
                state.pitch_target = max(-45.0, state.pitch_target - 10.0)
                print(f"[sim] pitch target = {state.pitch_target:.0f}")
            elif k in ("r", "R"):
                state.yaw_target = state.pitch_target = 0.0
                print("[sim] 姿态回正")
            elif k in ("q", "Q"):
                print("[sim] 退出")
                import os
                os._exit(0)


def interactive_server(conn: socket.socket, recorder):
    state = SimState()
    threading.Thread(target=keyboard_thread, args=(state,), daemon=True).start()

    # 连接后先发 ipc_user_info (真实平台行为)
    user_info = {"msg": "ipc_user_info", "user_name": "mock_user", "user_id": 4681,
                 "layout_type": 0}
    send_json(conn, user_info)
    if recorder:
        recorder.write(json.dumps({"t": time.time(), "obj": user_info}) + "\n")
        recorder.flush()

    t0 = time.time()
    last_att, last_gyro = t0, t0
    print(f"已连接客户端, 开始推送模拟数据 (attention {ATTENTION_PERIOD}s / gyro {GYRO_PERIOD}s)")

    try:
        while True:
            now = time.time()
            with state.lock:
                # 注意力: 向目标随机游走, 限制在 0~100
                state.attention_now += (state.attention_target - state.attention_now) * 0.3 \
                    + (math.sin(now * 0.7) * 2 + 3 * math.sin(now * 13.7))
                state.attention_now = max(5.0, min(100.0, state.attention_now))
                att_val = int(round(state.attention_now))

                # 头动: 平滑逼近目标角度 + 轻微抖动
                state.yaw_now += (state.yaw_target - state.yaw_now) * 0.15
                state.pitch_now += (state.pitch_target - state.pitch_now) * 0.15
                state.roll_now = 1.2 * math.sin(now * 0.4)
                yaw = state.yaw_now + 0.8 * math.sin(now * 5.1)
                pitch = state.pitch_now + 0.8 * math.sin(now * 4.3)

                blinks = state.blink_queue[:]
                state.blink_queue.clear()

            # 注意力: 1Hz
            if now - last_att >= ATTENTION_PERIOD:
                last_att = now
                obj = {"msg": "ipc_algorithm_test", "algorithm_name": "attention",
                       "result_args": {"data": att_val}}
                send_json(conn, obj)
                if recorder:
                    recorder.write(json.dumps({"t": now, "obj": obj}) + "\n")
                    recorder.flush()

            # 眨眼: 事件式立即发
            for _ in blinks:
                obj = {"msg": "ipc_algorithm_test", "algorithm_name": "blink",
                       "result_args": {"data": "1"}}
                send_json(conn, obj)
                if recorder:
                    recorder.write(json.dumps({"t": now, "obj": obj}) + "\n")
                    recorder.flush()

            # 陀螺仪: 40ms
            if now - last_gyro >= GYRO_PERIOD:
                last_gyro = now
                obj = {"msg": "ipc_algorithm_test", "algorithm_name": "gyroscope",
                       "result_args": {"data": {
                           "focus_x": 960 + yaw * 12, "focus_y": 540 - pitch * 12,
                           "focus_area_x": 0, "focus_area_y": 0,
                           "focus_area_width": 1920, "focus_area_height": 1080,
                           "gyroscope_x": yaw, "gyroscope_y": pitch,
                           "gyroscope_z": state.roll_now}}}
                send_json(conn, obj)
                if recorder:
                    recorder.write(json.dumps({"t": now, "obj": obj}) + "\n")
                    recorder.flush()

            time.sleep(0.005)
    except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError, OSError):
        print("客户端断开")


def replay_server(conn: socket.socket, path: str, loop: bool):
    """按记录的时间节奏回放真实平台会话 (可接 --record 录制的文件)"""
    events = []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            events.append((rec["t"], rec["obj"]))
    if not events:
        print("记录文件为空")
        return
    print(f"回放 {len(events)} 条消息, 时长 {events[-1][0] - events[0][0]:.1f} 秒"
          + (" (循环)" if loop else ""))
    try:
        while True:
            t_base = events[0][0]
            start = time.time()
            for t, obj in events:
                delay = (t - t_base) - (time.time() - start)
                if delay > 0:
                    time.sleep(delay)
                send_json(conn, obj)
            if not loop:
                break
            print("回放结束, 重头开始...")
    except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError, OSError):
        print("客户端断开")


def main():
    ap = argparse.ArgumentParser(description="HybridBCI 平台模拟服务器 (免头环调试)")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--record", type=str, help="把推送的消息记录到 jsonl 文件")
    ap.add_argument("--replay", type=str, help="回放 jsonl 记录文件(如真实平台会话)")
    ap.add_argument("--loop", action="store_true", help="回放模式循环播放")
    args = ap.parse_args()

    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind((HOST, args.port))
    srv.listen(1)
    print(f"HNNKMockServer 监听 {HOST}:{args.port} , 等待 Unity/客户端连接 ..."
          f"  (真实平台默认端口也是 8000, 联调真平台前请先关掉本模拟器)")

    recorder = open(args.record, "w", encoding="utf-8") if args.record else None

    while True:
        conn, addr = srv.accept()
        print(f"客户端接入: {addr}")
        if args.replay:
            replay_server(conn, args.replay, args.loop)
        else:
            interactive_server(conn, recorder)
        conn.close()
        if recorder:
            recorder.flush()


if __name__ == "__main__":
    main()
