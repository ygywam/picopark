// 피코파크 협동 기믹 관리 및 인원수 비례 동적 스케일링 (Dynamic Scaling)

export class GimmickManager {
  constructor() {
    this.key = null;
    this.keys = [];
    this.switches = [];
    this.pushBlocks = [];
    this.door = null;
    this.bridges = [];
    this.doorUnlocked = false;
    this.stageCleared = false;
    this.onWrongKey = null; // 오답 열쇠 거부 시 콜백
  }

  // 스테이지 데이터로부터 기믹 초기화 및 필요 인원수 반영
  initGimmicks(stageData, playerCount = 1) {
    this.stageCleared = false;
    this.doorUnlocked = false;
    this.requiredPlayers = stageData.requiredPlayers || 1;
    this.currentPlayerCount = playerCount;

    // 1. 단어 열쇠 / 복수 열쇠 초기화 (십계명 특별 스테이지 및 일반 스테이지 완벽 호환)
    const rawKeys = stageData.keys && stageData.keys.length > 0 
      ? stageData.keys 
      : [stageData.key];

    this.keys = rawKeys.map((k, idx) => ({
      id: idx,
      x: k.x,
      y: k.y,
      origX: k.x,
      origY: k.y,
      width: 28,
      height: 28,
      word: k.word || "",
      isCorrect: k.isCorrect !== undefined ? k.isCorrect : true,
      isCollected: false,
      holderId: null
    }));

    // 하위 호환 단일 key
    this.key = this.keys[0];

    // 2. 동시 발판 스위치 초기화
    this.switches = (stageData.switches || []).map(sw => ({
      x: sw.x,
      y: sw.y,
      width: sw.width || 48,
      height: 12,
      isPressed: false,
      targetId: sw.targetId
    }));

    // 3. 거대 협동 블록 초기화 (스테이지 지정 필요 인원수 엄격 준수)
    this.pushBlocks = (stageData.pushBlocks || []).map(pb => ({
      x: pb.x,
      y: pb.y,
      width: pb.width || 72,
      height: pb.height || 72,
      vx: 0,
      vy: 0,
      currentPushers: 0,
      requiredPushers: pb.requiredPushers || this.requiredPlayers || 1
    }));

    // 4. 연동 브릿지/문
    this.bridges = (stageData.bridges || []).map(br => ({
      x: br.x,
      y: br.y,
      width: br.width,
      height: br.height,
      isActive: false,
      requireAll: br.requireAll === true,
      triggerSwitchId: br.triggerSwitchId
    }));

    // 5. 탈출 문
    this.door = {
      x: stageData.door.x,
      y: stageData.door.y,
      width: 48,
      height: 64,
      enteredPlayers: new Set()
    };
  }

  // 활성화된 다리 및 상자를 밟을 수 있는 동적 플랫폼 목록으로 반환
  getActivePlatforms() {
    const list = [];
    this.bridges.forEach(br => {
      if (br.isActive) list.push(br);
    });
    this.pushBlocks.forEach(pb => {
      list.push(pb);
    });
    return list;
  }

  // 매 프레임 기믹 상호작용 업데이트
  update(players, platforms, sound) {
    if (this.stageCleared) return;

    const playerList = Array.from(players.values());

    // 1. 스위치 눌림 상태 업데이트
    this.switches.forEach(sw => {
      let pressedNow = false;
      playerList.forEach(p => {
        // 플레이어 발이 스위치 상단과 겹치는지 검사
        if (
          p.x + p.width > sw.x &&
          p.x < sw.x + sw.width &&
          p.y + p.height >= sw.y - 4 &&
          p.y + p.height <= sw.y + sw.height + 4
        ) {
          pressedNow = true;
        }
      });

      if (pressedNow && !sw.isPressed && sound) {
        sound.playSwitch();
      }
      sw.isPressed = pressedNow;
    });

    // 스위치와 브릿지(움직이는 발판/문/도우미 계단) 연동 (한 번 밟으면 영구 유지되는 도우미 발판 지원)
    this.bridges.forEach(br => {
      // 이미 영구 고정(latched)된 다리는 항상 유지
      if (br.isLatched) {
        br.isActive = true;
        return;
      }

      const relatedSwitches = this.switches.filter(s => s.targetId === br.triggerSwitchId);
      if (relatedSwitches.length === 0) return;

      // 다인 동시 스위치인지 여부 확인 (명시적 requireAll 또는 'all' 키워드)
      const isSimultaneous = relatedSwitches.length > 1 && (br.requireAll || br.triggerSwitchId.includes("all"));

      let activeNow = false;
      if (isSimultaneous) {
        activeNow = relatedSwitches.every(s => s.isPressed);
      } else {
        activeNow = relatedSwitches.some(s => s.isPressed);
      }

      // 도우미 발판(step, stairs, helper, ladder) 또는 다인 퍼즐 다리는 한 번 완성되면 영구 유지!
      const isHelper = br.triggerSwitchId.includes("step") || 
                       br.triggerSwitchId.includes("stairs") || 
                       br.triggerSwitchId.includes("helper") ||
                       br.triggerSwitchId.includes("ladder") ||
                       isSimultaneous;

      if (activeNow) {
        br.isActive = true;
        if (isHelper) {
          br.isLatched = true; // 영구 활성화 (아래에 남은 모든 친구들이 여유 있게 올라올 수 있도록 보장!)
        }
      } else if (!br.isLatched) {
        br.isActive = false;
      }
    });

    // 2. 거대 협동 블록 밀기 업데이트
    this.pushBlocks.forEach(block => {
      let leftPushers = 0;
      let rightPushers = 0;

      playerList.forEach(p => {
        const isYAligned = p.y + p.height > block.y && p.y < block.y + block.height;
        if (isYAligned) {
          // 왼쪽에서 오른쪽으로 미는 중
          if (p.x + p.width >= block.x - 4 && p.x + p.width <= block.x + 8 && p.vx > 0) {
            leftPushers++;
          }
          // 오른쪽에서 왼쪽으로 미는 중
          if (p.x <= block.x + block.width + 4 && p.x >= block.x + block.width - 8 && p.vx < 0) {
            rightPushers++;
          }
        }
      });

      // 현재 밀고 있는 인원수 기록 (블록 위 실시간 게이지 표시용)
      block.currentPushers = Math.max(leftPushers, rightPushers);

      // 요구 인원수 충족 시에만 블록 이동
      if (leftPushers >= block.requiredPushers) {
        block.x += 1.8;
      } else if (rightPushers >= block.requiredPushers) {
        block.x -= 1.8;
      }

      // 블록과 일반 플랫폼 간 충돌
      platforms.forEach(plat => {
        if (block.x + block.width > plat.x && block.x < plat.x + plat.width &&
            block.y + block.height > plat.y && block.y < plat.y + plat.height) {
          if (leftPushers >= block.requiredPushers) block.x = plat.x - block.width;
          if (rightPushers >= block.requiredPushers) block.x = plat.x + plat.width;
        }
      });
    });

    // 3. 단어 열쇠 획득 및 꼬리 추종 업데이트 (복수 열쇠 및 가짜 열쇠 지원)
    this.keys.forEach(k => {
      if (!k.isCollected) {
        // 이미 다른 열쇠를 소지한 플레이어는 제외
        playerList.forEach(p => {
          const isHoldingOther = this.keys.some(other => other.holderId === p.id);
          if (!isHoldingOther) {
            if (
              p.x < k.x + k.width &&
              p.x + p.width > k.x &&
              p.y < k.y + k.height &&
              p.y + p.height > k.y
            ) {
              k.isCollected = true;
              k.holderId = p.id;
              if (sound) sound.playKeyCollect();
            }
          }
        });
      } else {
        // 열쇠를 가진 플레이어 뒤를 부드럽게 추종
        const holder = players.get(k.holderId);
        if (holder) {
          const targetX = holder.facing === 1 ? holder.x - 26 : holder.x + holder.width + 6;
          const targetY = holder.y + 2 + Math.sin(Date.now() / 150) * 4;
          k.x += (targetX - k.x) * 0.22;
          k.y += (targetY - k.y) * 0.22;

          // 열쇠를 소지한 플레이어가 문에 도달했을 때 판정!
          if (
            !this.doorUnlocked &&
            holder.x + holder.width > this.door.x &&
            holder.x < this.door.x + this.door.width &&
            holder.y + holder.height > this.door.y &&
            holder.y < this.door.y + this.door.height
          ) {
            if (k.isCorrect) {
              // 정답 열쇠: 문 개방 성공!
              this.doorUnlocked = true;
              if (sound) sound.playKeyCollect();
            } else {
              // 가짜 열쇠: 문이 열리지 않고 거부 및 원래 자리로 튕겨남!
              if (sound) sound.playSwitch();
              if (this.onWrongKey) {
                this.onWrongKey(k.word);
              }
              // 소유권 해제 및 원위치 복귀
              k.isCollected = false;
              k.holderId = null;
              k.x = k.origX;
              k.y = k.origY;
            }
          }
        } else {
          // 플레이어가 나가거나 사라지면 제자리 복귀
          k.isCollected = false;
          k.holderId = null;
          k.x = k.origX;
          k.y = k.origY;
        }
      }
    });

    // 하위 호환용 this.key 갱신
    this.key = this.keys.find(k => k.isCollected) || this.keys[0];

    // 4. 문 도착 및 전원 탈출 체크
    if (this.doorUnlocked) {
      this.door.enteredPlayers.clear();
      playerList.forEach(p => {
        if (
          p.x + p.width > this.door.x &&
          p.x < this.door.x + this.door.width &&
          p.y + p.height > this.door.y &&
          p.y < this.door.y + this.door.height
        ) {
          this.door.enteredPlayers.add(p.id);
        }
      });

      // 모든 플레이어가 문 안으로 들어왔을 때(최소 필요 인원수 충족 필수) 스테이지 클리어!
      const minNeeded = Math.max(playerList.length, this.requiredPlayers || 1);
      if (playerList.length > 0 && this.door.enteredPlayers.size >= minNeeded) {
        this.stageCleared = true;
        if (sound) sound.playStageClear();
      }
    }
  }

  // 기믹 렌더링 (토이박스 아케이드 스타일)
  draw(ctx) {
    // 1. 발판 스위치 그리기 (입체 압력 버튼)
    this.switches.forEach(sw => {
      // 받침대
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(sw.x - 2, sw.y + 6, sw.width + 4, 6, 3);
      else ctx.rect(sw.x - 2, sw.y + 6, sw.width + 4, 6);
      ctx.fill();

      // 버튼 상판
      const h = sw.isPressed ? 4 : 9;
      const y = sw.isPressed ? sw.y + 3 : sw.y - 2;
      ctx.fillStyle = sw.isPressed ? "#10b981" : "#f43f5e";
      ctx.strokeStyle = sw.isPressed ? "#047857" : "#be123c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(sw.x + 2, y, sw.width - 4, h, 4);
      else ctx.rect(sw.x + 2, y, sw.width - 4, h);
      ctx.fill();
      ctx.stroke();
    });

    // 2. 브릿지/가동 벽 그리기
    this.bridges.forEach(br => {
      if (br.isActive) {
        ctx.fillStyle = "#34d399";
        ctx.strokeStyle = "#059669";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(br.x, br.y, br.width, br.height, 6);
        else ctx.rect(br.x, br.y, br.width, br.height);
        ctx.fill();
        ctx.stroke();

        // 상단 하이라이트
        ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
        ctx.fillRect(br.x + 4, br.y + 2, Math.max(0, br.width - 8), 4);
      } else {
        // 비활성 점선 표시 + 동시 스위치 필요 안내
        ctx.strokeStyle = br.requireAll ? "rgba(244, 63, 94, 0.55)" : "rgba(148, 163, 184, 0.7)";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(br.x, br.y, br.width, br.height, 6);
        else ctx.rect(br.x, br.y, br.width, br.height);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // 3. 거대 협동 블록 그리기 (나무 상자 X자 패턴 + 실시간 인원 게이지)
    this.pushBlocks.forEach(pb => {
      const cur = pb.currentPushers || 0;
      const req = pb.requiredPushers || 1;
      const isEnough = cur >= req;

      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(pb.x, pb.y, pb.width, pb.height, 8);
      else ctx.rect(pb.x, pb.y, pb.width, pb.height);
      ctx.fillStyle = isEnough ? "#fbbf24" : "#d97706";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#78350f";
      ctx.stroke();

      // 내부 나무 틀 & X자 보강재
      const pad = 7;
      ctx.fillStyle = isEnough ? "#fde68a" : "#f59e0b";
      ctx.fillRect(pb.x + pad, pb.y + pad, pb.width - pad * 2, pb.height - pad * 2);
      ctx.strokeStyle = "rgba(120, 53, 15, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pb.x + pad, pb.y + pad);
      ctx.lineTo(pb.x + pb.width - pad, pb.y + pb.height - pad);
      ctx.moveTo(pb.x + pb.width - pad, pb.y + pad);
      ctx.lineTo(pb.x + pad, pb.y + pb.height - pad);
      ctx.stroke();

      // 필요 인원 배지 (실시간 게이지)
      const badgeW = Math.min(pb.width - 6, 58);
      const badgeH = 22;
      const bx = pb.x + (pb.width - badgeW) / 2;
      const by = pb.y + (pb.height - badgeH) / 2;
      ctx.fillStyle = isEnough ? "#15803d" : "rgba(15, 23, 42, 0.85)";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, badgeW, badgeH, 11);
      else ctx.rect(bx, by, badgeW, badgeH);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`👥 ${cur}/${req}`, pb.x + pb.width / 2, pb.y + pb.height / 2 + 1);
      ctx.restore();
    });

    // 4. 탈출 문 그리기 (아치형 토이박스 도어 + 인원 진행도)
    ctx.save();
    const dx = this.door.x;
    const dy = this.door.y;
    const dw = this.door.width;
    const dh = this.door.height;

    // 문 외곽 프레임
    ctx.fillStyle = this.doorUnlocked ? "#16a34a" : "#475569";
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(dx, dy, dw, dh, [24, 24, 4, 4]);
    else ctx.rect(dx, dy, dw, dh);
    ctx.fill();
    ctx.stroke();

    // 문 안쪽
    ctx.fillStyle = this.doorUnlocked ? "#86efac" : "#334155";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(dx + 6, dy + 6, dw - 12, dh - 8, [18, 18, 2, 2]);
    else ctx.rect(dx + 6, dy + 6, dw - 12, dh - 8);
    ctx.fill();

    // 문 손잡이 / 열쇠 구멍
    ctx.fillStyle = this.doorUnlocked ? "#15803d" : "#fbbf24";
    ctx.beginPath();
    ctx.arc(dx + dw - 13, dy + dh / 2 + 4, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // 문 위 상태 배지
    const entered = this.door.enteredPlayers ? this.door.enteredPlayers.size : 0;
    const target = Math.max(this.currentPlayerCount || 1, this.requiredPlayers || 1);
    const labelText = this.doorUnlocked ? `OPEN ${entered}/${target}` : "LOCK";
    ctx.font = "bold 11px sans-serif";
    const lw = ctx.measureText(labelText).width + 14;
    ctx.fillStyle = this.doorUnlocked ? "#16a34a" : "#1e293b";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(dx + dw / 2 - lw / 2, dy - 26, lw, 20, 10);
    else ctx.rect(dx + dw / 2 - lw / 2, dy - 26, lw, 20);
    ctx.fill();

    ctx.fillStyle = this.doorUnlocked ? "#ffffff" : "#fbbf24";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(labelText, dx + dw / 2, dy - 16);
    ctx.restore();

    // 5. 단어 열쇠 / 황금 열쇠 그리기 (모든 열쇠 및 단어 카드 배지)
    const keyList = this.keys && this.keys.length > 0 ? this.keys : [this.key];
    const bob = Math.sin(Date.now() / 180) * 3;

    keyList.forEach(k => {
      ctx.save();
      ctx.translate(k.x + k.width / 2, k.y + k.height / 2 + bob);

      // 열쇠 머리 위에 단어 배지 렌더링 (십계명 말씀 단어)
      if (k.word) {
        ctx.save();
        ctx.font = "bold 13px sans-serif";
        const textWidth = ctx.measureText(k.word).width;
        const badgeW = textWidth + 14;
        const badgeH = 22;
        const badgeX = -badgeW / 2;
        const badgeY = -34;

        // 배지 배경 그림자 및 본체
        ctx.fillStyle = k.isCollected ? "#fef08a" : "#ffffff";
        ctx.strokeStyle = k.isCollected ? "#eab308" : "#94a3b8";
        ctx.lineWidth = 1.8;

        if (ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
          ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);
        }

        // 단어 텍스트
        ctx.fillStyle = "#0f172a";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(k.word, 0, badgeY + badgeH / 2);
        ctx.restore();
      }

      ctx.fillStyle = "#facc15";
      ctx.strokeStyle = "#ca8a04";
      ctx.lineWidth = 2;

      // 열쇠 머리
      ctx.beginPath();
      ctx.arc(0, -4, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, -4, 3, 0, Math.PI * 2);
      ctx.fill();

      // 열쇠 몸체와 이빨
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 14);
      ctx.moveTo(0, 10);
      ctx.lineTo(4, 10);
      ctx.moveTo(0, 14);
      ctx.lineTo(4, 14);
      ctx.stroke();

      ctx.restore();
    });
  }
}
