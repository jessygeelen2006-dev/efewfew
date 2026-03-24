import { VideoData } from '../types';
import { VIDEO_WIDTH, VIDEO_HEIGHT, TIMING } from '../constants';

// Helper to draw wrapped text with line spacing control
export const drawWrappedText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) => {
  const words = text.split(' ');
  let line = '';
  let currentY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    const testWidth = metrics.width;
    
    if (testWidth > maxWidth && n > 0) {
      ctx.fillText(line, x, currentY);
      line = words[n] + ' ';
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line, x, currentY);
  return currentY + lineHeight;
};

export const drawFrame = (
  ctx: CanvasRenderingContext2D,
  time: number,
  data: VideoData,
  listStartTime: number = TIMING.LIST_START // Add optional parameter with default
) => {
  const { hook, items, theme, revealDuration } = data;
  const width = VIDEO_WIDTH;
  const height = VIDEO_HEIGHT;

  // Background: White
  ctx.fillStyle = theme.bgColor;
  ctx.fillRect(0, 0, width, height);

  // TikTok Safety Zones
  // We leave more space on sides (80px) and top/bottom to avoid UI elements
  const sideMargin = 80;
  const topMargin = 350; // Space for Title + TikTok Top UI
  const contentWidth = width - (sideMargin * 2);
  const rowHeight = 220; // Slightly smaller to fit well
  
  // --- HEADER ---
  ctx.fillStyle = theme.textColor;
  ctx.font = 'bold 60px Inter'; // Big Bold Title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  
  // Draw Title at top (Wrapped if necessary)
  drawWrappedText(ctx, hook.toUpperCase(), width / 2, 150, width - 100, 75);

  // --- GRID SETUP ---
  const startY = topMargin;
  
  ctx.lineWidth = 5;
  ctx.strokeStyle = theme.accentColor;
  ctx.lineCap = 'butt';

  // 1. Top Main Border
  ctx.beginPath();
  ctx.moveTo(sideMargin, startY);
  ctx.lineTo(width - sideMargin, startY);
  ctx.stroke();

  // Column Divider Position (45% for Label, 55% for Answer) to accommodate longer Dutch words
  const dividerX = sideMargin + (contentWidth * 0.45);

  // --- DRAW ROWS ---
  items.forEach((item, index) => {
    const rowY = startY + (index * rowHeight);
    const nextRowY = rowY + rowHeight;
    const centerY = rowY + (rowHeight / 2);

    // Grid: Bottom Border
    ctx.beginPath();
    ctx.moveTo(sideMargin, nextRowY);
    ctx.lineTo(width - sideMargin, nextRowY);
    ctx.stroke();

    // Grid: Vertical Divider
    ctx.beginPath();
    ctx.moveTo(dividerX, rowY);
    ctx.lineTo(dividerX, nextRowY);
    ctx.stroke();

    // --- REVEAL LOGIC ---
    // Use the variable revealDuration from data, defaulting to 1.5 if undefined
    const duration = revealDuration || 1.5;

    // Strict Sequential Logic:
    // The next item starts EXACTLY when the previous one finishes.
    // Start Time = List Start + (Index * Duration)
    const itemRevealStart = listStartTime + (index * duration);
    
    // Calculate progress (0 to 1)
    let revealProgress = 0;

    if (time > itemRevealStart) {
        const rawProgress = Math.min(1, (time - itemRevealStart) / duration);
        // Smooth easing (Cubic Ease Out)
        revealProgress = 1 - Math.pow(1 - rawProgress, 3);
    }

    // --- LEFT COLUMN (Label/Amount) ---
    ctx.save();
    // Clip left cell to prevent text from spilling out
    ctx.beginPath();
    ctx.rect(sideMargin, rowY, dividerX - sideMargin, rowHeight);
    ctx.clip();

    ctx.fillStyle = theme.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 45px Inter'; // Slightly smaller to fit long words
    
    const labelCenterX = sideMargin + ((dividerX - sideMargin) / 2);
    // Wrap label if it's long (e.g. "1.5 Pakjes")
    drawWrappedText(ctx, item.label, labelCenterX, centerY - 20, (dividerX - sideMargin) - 20, 55);
    ctx.restore();

    // --- RIGHT COLUMN (Answer/Cost) ---
    const textX = dividerX + 40; // Padding inside right cell
    const maxTextWidth = (width - sideMargin) - textX - 10;
    
    ctx.save();
    // Clip to cell to prevent bleeding
    ctx.beginPath();
    ctx.rect(dividerX, rowY, contentWidth - (dividerX - sideMargin), rowHeight);
    ctx.clip();

    ctx.fillStyle = theme.textColor;
    ctx.textAlign = 'left';
    ctx.font = '50px Inter'; // Standard font for answer
    
    // Draw text vertically centered roughly
    drawWrappedText(ctx, item.text, textX, centerY - 25, maxTextWidth, 60);

    // --- REDACT BAR (The Cover) ---
    if (revealProgress < 1) {
       const cellRightEdge = width - sideMargin;
       const cellWidth = cellRightEdge - dividerX;
       
       // Slide from 0 to width
       const slideOffset = revealProgress * cellWidth;
       
       ctx.fillStyle = theme.cardColor; // Black bar
       
       // Draw bar covering the text
       ctx.fillRect(
         dividerX + slideOffset, 
         rowY + 20, // Padding top inside cell
         cellWidth - slideOffset, 
         rowHeight - 40 // Padding bottom inside cell
       );
    }
    
    ctx.restore();
  });

  // Grid: Outer Left Border
  ctx.beginPath();
  ctx.moveTo(sideMargin, startY);
  ctx.lineTo(sideMargin, startY + (items.length * rowHeight));
  ctx.stroke();

  // Grid: Outer Right Border
  ctx.beginPath();
  ctx.moveTo(width - sideMargin, startY);
  ctx.lineTo(width - sideMargin, startY + (items.length * rowHeight));
  ctx.stroke();
};