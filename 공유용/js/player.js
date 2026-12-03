// 플레이어 캐릭터 렌더링 및 모션 관리 (피코파크 토이박스 스타일)

export class PlayerRenderer {
  static draw(ctx, player, isMe) {
    const { x, y, width = 36, height = 36, color, nickname, isHost, facing = 1, isStackedUnder, isStackedAbove, vy = 0 } = player;

    ctx.save();
    ctx.translate(x + width / 2, y + height);

    // 점프/착지 탄성(Squash & Stretch)
    const stretchY = Math.max(0.88, Math.min(1.12, 1 - vy * 0.01));
    const stretchX = 1 / stretchY;
    ctx.scale(stretchX, stretchY);
    ctx.translate(-width / 2, -height);

    // 0. 발밑 그림자
    ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
    ctx.beginPath();
    ctx.ellipse(width / 2, height + 2, width * 0.48, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1. "내 캐릭터(ME)" 식별 인디케이터
    if (isMe) {
      const bob = Math.sin(Date.now() / 200) * 3;
      // 발밑 노란 글로우 링
      ctx.beginPath();
      ctx.ellipse(width / 2, height + 3, width * 0.68, 6, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(245, 158, 11, 0.75)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // 머리 위 ME 필 배지 + 화살표
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(width / 2 - 14, -39 + bob, 28, 15, 7.5);
      else ctx.rect(width / 2 - 14, -39 + bob, 28, 15);
      ctx.fill();
      ctx.stroke();

      ctx.font = "bold 9px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("ME", width / 2, -31.5 + bob);
      ctx.textBaseline = "alphabetic";

      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.moveTo(width / 2 - 4, -22 + bob);
      ctx.lineTo(width / 2 + 4, -22 + bob);
      ctx.lineTo(width / 2, -16 + bob);
      ctx.closePath();
      ctx.fill();
    }

    // 2. 머리 위 닉네임 & 방장 왕관 (가독성 흰색 외곽선)
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    const displayName = (isHost ? "👑 " : "") + nickname;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.strokeText(displayName, width / 2, -8);
    ctx.fillStyle = "#1e293b";
    ctx.fillText(displayName, width / 2, -8);

    // 3. 고양이 귀 그리기 (선명한 외곽선 포함)
    ctx.fillStyle = color;
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";

    // 왼쪽 귀
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.lineTo(8, -8);
    ctx.lineTo(14, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 오른쪽 귀
    ctx.beginPath();
    ctx.moveTo(width - 14, 3);
    ctx.lineTo(width - 8, -8);
    ctx.lineTo(width - 4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. 몸통 (둥근 모서리 사각형 + 선명한 외곽선 + 상단 하이라이트)
    const radius = 10;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, 0, width, height, radius);
    else ctx.rect(0, 0, width, height);
    ctx.fillStyle = color;
    ctx.fill();

    // 상단 은은한 하이라이트
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(0, 0, width, 8);
    ctx.restore();

    // 외곽선
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "#1e293b";
    ctx.stroke();

    // 5. 표정 렌더링
    const eyeOffsetX = facing === 1 ? 4 : -4;

    if (isStackedUnder) {
      // 밑에 깔려서 낑낑대는 표정 (> <)
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";

      // 왼쪽 눈 (>)
      ctx.beginPath();
      ctx.moveTo(width / 2 - 8 + eyeOffsetX, 14);
      ctx.lineTo(width / 2 - 4 + eyeOffsetX, 17);
      ctx.lineTo(width / 2 - 8 + eyeOffsetX, 20);
      ctx.stroke();

      // 오른쪽 눈 (<)
      ctx.beginPath();
      ctx.moveTo(width / 2 + 8 + eyeOffsetX, 14);
      ctx.lineTo(width / 2 + 4 + eyeOffsetX, 17);
      ctx.lineTo(width / 2 + 8 + eyeOffsetX, 20);
      ctx.stroke();

      // 땀방울 연출
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(width + 4, 8, 3, 0, Math.PI * 2);
      ctx.fill();

    } else if (isStackedAbove || player.vy < -1) {
      // 머리 위에 올라타거나 점프할 때 활짝 웃는 눈 (^ ^)
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";

      ctx.beginPath();
      ctx.arc(width / 2 - 6 + eyeOffsetX, 18, 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(width / 2 + 6 + eyeOffsetX, 18, 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();

    } else {
      // 평소 눈 (동글동글 깜빡임)
      const isBlinking = (Math.floor(Date.now() / 2500) % 2 === 0) && (Date.now() % 2500 < 150);

      if (isBlinking) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(width / 2 - 9 + eyeOffsetX, 16);
        ctx.lineTo(width / 2 - 3 + eyeOffsetX, 16);
        ctx.moveTo(width / 2 + 3 + eyeOffsetX, 16);
        ctx.lineTo(width / 2 + 9 + eyeOffsetX, 16);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(width / 2 - 6 + eyeOffsetX, 15, 3.5, 0, Math.PI * 2);
        ctx.arc(width / 2 + 6 + eyeOffsetX, 15, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // 눈동자
        ctx.fillStyle = "#0f172a";
        const pupilOffset = facing === 1 ? 1 : -1;
        ctx.beginPath();
        ctx.arc(width / 2 - 6 + eyeOffsetX + pupilOffset, 15, 2, 0, Math.PI * 2);
        ctx.arc(width / 2 + 6 + eyeOffsetX + pupilOffset, 15, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 작은 입
    ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(width / 2 + eyeOffsetX, 24, 2.5, 0, Math.PI);
    ctx.stroke();

    ctx.restore();
  }
}
