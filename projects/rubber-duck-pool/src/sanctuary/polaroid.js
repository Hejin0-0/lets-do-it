export function composePolaroidDataUrl(sourceCanvas, {
  stars = 3,
  score = 84,
  framedCount = 0,
  tags = [],
  tempC = 38.4,
  filterLabel = 'GHIBLI FILM',
  timeLabel = '18:12',
  title = 'SUANBO HYDRO SANCTUARY',
  hashtag = '#RubberDuckPool · #WebGPU',
} = {}) {
  const W = 920;
  const H = 1080;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  // Warm cold-press Instax/Polaroid cardstock background
  ctx.fillStyle = '#fbf4e4';
  ctx.fillRect(0, 0, W, H);

  // Subtle paper vignette & border ink
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.2, W * 0.5, H * 0.5, W * 0.8);
  grad.addColorStop(0, 'rgba(255, 252, 245, 0.0)');
  grad.addColorStop(1, 'rgba(130, 96, 56, 0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#3a2618';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Center-crop source WebGPU canvas into 840x740 photo window
  const padX = 40;
  const padY = 42;
  const photoW = W - padX * 2;
  const photoH = 740;
  ctx.fillStyle = '#142234';
  ctx.fillRect(padX, padY, photoW, photoH);

  if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
    const srcRatio = sourceCanvas.width / sourceCanvas.height;
    const dstRatio = photoW / photoH;
    let sx = 0, sy = 0, sw = sourceCanvas.width, sh = sourceCanvas.height;
    if (srcRatio > dstRatio) {
      sw = sourceCanvas.height * dstRatio;
      sx = (sourceCanvas.width - sw) * 0.5;
    } else {
      sh = sourceCanvas.width / dstRatio;
      sy = (sourceCanvas.height - sh) * 0.5;
    }
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, padX, padY, photoW, photoH);
  }

  ctx.strokeStyle = 'rgba(58, 38, 24, 0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(padX, padY, photoW, photoH);

  // Editorial bottom caption area
  const baseY = padY + photoH + 54;
  ctx.fillStyle = '#3a2618';
  ctx.font = '900 30px "Georgia", "Apple SD Gothic Neo", serif';
  ctx.fillText(title, padX, baseY);

  const starStr = `${'★'.repeat(Math.max(1, Math.min(3, stars)))}${'☆'.repeat(Math.max(0, 3 - stars))}`;
  ctx.fillStyle = '#c87b0a';
  ctx.font = '900 34px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${starStr}  ${score}pt`, W - padX, baseY);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#6b4322';
  ctx.font = '700 18px "SF Mono", "Menlo", monospace';
  ctx.fillText(`${timeLabel}  ·  ${Number(tempC).toFixed(1)}°C  ·  ${framedCount} DUCKS  ·  ${filterLabel.toUpperCase()}`, padX, baseY + 42);

  // Tag pills
  const tagText = tags.length ? tags.slice(0, 4).map((t) => `#${String(t).toUpperCase()}`).join('   ') : '#ONSEN   #SANCTUARY';
  ctx.fillStyle = '#1c7c70';
  ctx.font = '800 17px "SF Mono", "Menlo", monospace';
  ctx.fillText(tagText, padX, baseY + 80);

  ctx.fillStyle = '#8b684a';
  ctx.font = '700 16px "SF Mono", "Menlo", monospace';
  ctx.fillText(hashtag, padX, baseY + 122);

  // Tilted vermilion Suanbo 1968 stamp on bottom-right
  ctx.save();
  ctx.translate(W - 146, baseY + 96);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(184, 29, 24, 0.82)';
  ctx.lineWidth = 4;
  ctx.strokeRect(-92, -30, 184, 60);
  ctx.fillStyle = 'rgba(184, 29, 24, 0.86)';
  ctx.font = '900 17px "SF Mono", "Menlo", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SUANBO · 1968', 0, -4);
  ctx.font = '800 13px "SF Mono", "Menlo", monospace';
  ctx.fillText('ARCHIVE VERIFIED', 0, 18);
  ctx.restore();

  return out.toDataURL('image/png');
}
