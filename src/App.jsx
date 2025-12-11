import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Upload, Eraser, Download, Undo, RefreshCw, Image as ImageIcon, Sparkles, ZoomIn, ZoomOut, Hand, Move } from 'lucide-react';

export default function App() {
  const [image, setImage] = useState(null);
  const [brushSize, setBrushSize] = useState(50);
  const [isProcessing, setIsProcessing] = useState(false);
  const [history, setHistory] = useState([]); // Stores objects: { main: string, mask: string }
  
  // Viewport State
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [toolMode, setToolMode] = useState('brush'); // 'brush' | 'pan'
  const [isDragging, setIsDragging] = useState(false);
  
  // Cursor State
  const [cursorPos, setCursorPos] = useState({ x: -100, y: -100 });
  const [showCursor, setShowCursor] = useState(false);

  const dragStartRef = useRef({ x: 0, y: 0 });
  const lastPositionRef = useRef({ x: 0, y: 0 });

  const canvasRef = useRef(null);
  const maskCanvasRef = useRef(null);
  const containerRef = useRef(null); 
  const [isDrawing, setIsDrawing] = useState(false);
  const [imgDimensions, setImgDimensions] = useState({ width: 0, height: 0 });

  // Handle Initial Drawing when image loads
  useEffect(() => {
    if (image && canvasRef.current && maskCanvasRef.current) {
      const { width, height } = imgDimensions;

      // Setup Main Canvas with Original Resolution
      const ctx = canvasRef.current.getContext('2d');
      canvasRef.current.width = width;
      canvasRef.current.height = height;
      ctx.drawImage(image, 0, 0, width, height);

      // Setup/Reset Mask Canvas
      const maskCtx = maskCanvasRef.current.getContext('2d');
      maskCanvasRef.current.width = width;
      maskCanvasRef.current.height = height;
      maskCtx.clearRect(0, 0, width, height);
      
      // Reset View
      centerImage(width, height);
    }
  }, [image, imgDimensions]);

  const centerImage = (imgW, imgH) => {
    if (!containerRef.current) return;
    const containerW = containerRef.current.clientWidth;
    const containerH = containerRef.current.clientHeight;
    
    const scaleX = (containerW - 40) / imgW;
    const scaleY = (containerH - 40) / imgH;
    const initialScale = Math.min(scaleX, scaleY, 1); 
    
    setScale(initialScale);
    
    const displayW = imgW * initialScale;
    const displayH = imgH * initialScale;
    
    setPosition({
      x: (containerW - displayW) / 2,
      y: (containerH - displayH) / 2
    });
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        setImgDimensions({ width: img.width, height: img.height });
        setImage(img);
        setHistory([]);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  // --- Zoom & Pan Controls ---
  const handleZoom = (delta) => {
    setScale(prev => {
      const newScale = Math.max(0.1, Math.min(5, prev + delta));
      return newScale;
    });
  };

  const handleWheel = (e) => {
    if (e.ctrlKey || toolMode === 'pan') {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      handleZoom(delta);
    }
  };

  // --- Input Handlers ---
  const getClientPos = (e) => {
    if (e.touches && e.touches.length > 0) {
      return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    return { x: e.clientX, y: e.clientY };
  };

  const handleMouseDown = (e) => {
    if (!image || isProcessing) return;
    const pos = getClientPos(e);

    if (toolMode === 'pan' || (e.button === 1)) { 
      setIsDragging(true);
      dragStartRef.current = pos;
      lastPositionRef.current = { ...position };
      return;
    }

    if (toolMode === 'brush') {
      setIsDrawing(true);
      draw(e);
    }
  };

  const handleMouseMove = (e) => {
    const pos = getClientPos(e);

    // Update Cursor Position for Visualizer
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCursorPos({
        x: pos.x - rect.left,
        y: pos.y - rect.top
      });
    }

    if (isDragging) {
      const dx = pos.x - dragStartRef.current.x;
      const dy = pos.y - dragStartRef.current.y;
      setPosition({
        x: lastPositionRef.current.x + dx,
        y: lastPositionRef.current.y + dy
      });
      return;
    }

    if (isDrawing) {
      draw(e);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setIsDrawing(false);
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx.beginPath();
    }
  };

  const handleMouseEnter = () => setShowCursor(true);
  const handleMouseLeave = () => {
    setShowCursor(false);
    setIsDrawing(false);
    setIsDragging(false);
  };

  // --- Drawing Logic ---
  const getCanvasCoordinates = (e) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    
    const rect = canvasRef.current.getBoundingClientRect();
    const pos = getClientPos(e);

    const relativeX = pos.x - rect.left;
    const relativeY = pos.y - rect.top;

    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;

    return {
      x: relativeX * scaleX,
      y: relativeY * scaleY
    };
  };

  const draw = (e) => {
    if (!isDrawing || !image || isProcessing || !canvasRef.current || !maskCanvasRef.current) return;
    
    const { x, y } = getCanvasCoordinates(e);

    const ctx = canvasRef.current.getContext('2d');
    const maskCtx = maskCanvasRef.current.getContext('2d');

    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 0, 0, 0.5)';
    
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);

    maskCtx.lineWidth = brushSize;
    maskCtx.lineCap = 'round';
    maskCtx.lineJoin = 'round';
    maskCtx.strokeStyle = 'red'; 
    
    maskCtx.lineTo(x, y);
    maskCtx.stroke();
    maskCtx.beginPath();
    maskCtx.moveTo(x, y);
  };

  // --- Inpainting Logic ---
  const processInpainting = async () => {
    if (!image || isProcessing || !canvasRef.current || !maskCanvasRef.current) return;
    
    // FIX 1: Save BOTH Main Canvas and Mask Canvas state
    const currentMainState = canvasRef.current.toDataURL();
    const currentMaskState = maskCanvasRef.current.toDataURL();
    setHistory(prev => [...prev, { main: currentMainState, mask: currentMaskState }]);

    setIsProcessing(true);

    setTimeout(() => {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const width = canvas.width;
      const height = canvas.height;

      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData.data;

      const maskCanvas = maskCanvasRef.current;
      const maskCtx = maskCanvas.getContext('2d');
      const maskDataRaw = maskCtx.getImageData(0, 0, width, height).data;

      const isMask = new Int8Array(width * height);

      for (let i = 0; i < width * height; i++) {
        // FIX 2: Increased threshold to avoid invisible anti-aliased pixels triggering erase
        if (maskDataRaw[i * 4 + 3] > 20) isMask[i] = 1; 
        else isMask[i] = 0;
      }

      let changes = true;
      let maxIterations = 200; 
      
      while (changes && maxIterations > 0) {
        changes = false;
        maxIterations--;
        const boundaryPixels = [];
        
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            if (isMask[idx] === 1) {
              let r=0, g=0, b=0, count=0;
              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  if (dx === 0 && dy === 0) continue;
                  const nx = x + dx, ny = y + dy;
                  if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                    const nIdx = ny * width + nx;
                    if (isMask[nIdx] === 0) {
                      r += data[nIdx * 4];
                      g += data[nIdx * 4 + 1];
                      b += data[nIdx * 4 + 2];
                      count++;
                    }
                  }
                }
              }
              if (count > 0) {
                boundaryPixels.push({
                  idx,
                  r: Math.floor(r / count),
                  g: Math.floor(g / count),
                  b: Math.floor(b / count)
                });
              }
            }
          }
        }

        if (boundaryPixels.length > 0) {
          changes = true;
          for (const p of boundaryPixels) {
            data[p.idx * 4] = p.r;
            data[p.idx * 4 + 1] = p.g;
            data[p.idx * 4 + 2] = p.b;
            data[p.idx * 4 + 3] = 255;
            isMask[p.idx] = 0;
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      maskCtx.clearRect(0, 0, width, height);
      setIsProcessing(false);
    }, 100);
  };

  const handleUndo = () => {
    if (history.length === 0 || !canvasRef.current || !maskCanvasRef.current) return;
    
    const lastState = history[history.length - 1]; // Object { main, mask }
    
    // Restore Main Canvas
    const imgMain = new Image();
    imgMain.onload = () => {
      const ctx = canvasRef.current.getContext('2d');
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      ctx.drawImage(imgMain, 0, 0);
    };
    imgMain.src = lastState.main;

    // FIX 1 (Part 2): Restore Mask Canvas as well
    const imgMask = new Image();
    imgMask.onload = () => {
        const maskCtx = maskCanvasRef.current.getContext('2d');
        maskCtx.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
        maskCtx.drawImage(imgMask, 0, 0);
    }
    imgMask.src = lastState.mask;

    setHistory(prev => prev.slice(0, -1));
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `repaired_image_${Date.now()}.png`;
    link.href = canvasRef.current.toDataURL('image/png', 1.0);
    link.click();
  };

  const handleReset = () => {
    if (!image || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    ctx.drawImage(image, 0, 0, imgDimensions.width, imgDimensions.height);
    if (maskCanvasRef.current) {
      const maskCtx = maskCanvasRef.current.getContext('2d');
      maskCtx.clearRect(0, 0, imgDimensions.width, imgDimensions.height);
    }
    setHistory([]);
  };

  const resetView = () => {
    if (imgDimensions.width > 0) centerImage(imgDimensions.width, imgDimensions.height);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center py-6 font-sans text-slate-800 select-none">
      <div className="w-full max-w-6xl px-4 flex flex-col h-[90vh]">
        
        {/* Header */}
        <div className="mb-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
             <div className="p-2 bg-blue-600 rounded-lg shadow-sm">
                <Sparkles className="w-5 h-5 text-white" />
             </div>
             <div>
                <h1 className="text-xl font-bold text-slate-900">智能图片修复工具</h1>
                <p className="text-xs text-slate-500">高清原图无损修复</p>
             </div>
          </div>
          
          <div className="flex gap-2">
             <label className="btn-primary flex items-center gap-2 cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-all shadow-sm text-sm">
                <Upload size={16} />
                <span>上传图片</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
              {image && (
                 <button 
                  onClick={handleDownload}
                  disabled={isProcessing}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-medium transition-all shadow-sm disabled:opacity-50 text-sm"
                >
                  <Download size={16} />
                  下载结果
                </button>
              )}
          </div>
        </div>

        {/* Main Workspace */}
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-100 flex-1 flex flex-col relative">
          
          {/* Toolbar */}
          <div className="bg-white border-b border-slate-200 p-2 flex gap-4 items-center justify-between shrink-0 z-20 shadow-sm">
            {image ? (
              <>
              <div className="flex items-center gap-2 border-r border-slate-200 pr-4">
                  <div className="flex bg-slate-100 p-1 rounded-lg">
                    <button
                      onClick={() => setToolMode('brush')}
                      className={`p-2 rounded-md flex items-center gap-2 text-sm font-medium transition-all ${toolMode === 'brush' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      <Eraser size={18} />
                      涂抹
                    </button>
                    <button
                      onClick={() => setToolMode('pan')}
                      className={`p-2 rounded-md flex items-center gap-2 text-sm font-medium transition-all ${toolMode === 'pan' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      <Hand size={18} />
                      拖拽
                    </button>
                  </div>

                  {toolMode === 'brush' && (
                    <div className="flex items-center gap-2 px-2">
                      <span className="text-xs font-bold text-slate-400 uppercase">笔刷</span>
                      <input 
                        type="range" 
                        min="5" 
                        max="300" 
                        value={brushSize} 
                        onChange={(e) => setBrushSize(parseInt(e.target.value))}
                        className="w-24 h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                      />
                      <div 
                        className="w-4 h-4 rounded-full bg-red-500 opacity-50 border border-slate-300"
                        style={{ width: Math.min(20, brushSize/10), height: Math.min(20, brushSize/10) }}
                      ></div>
                    </div>
                  )}
              </div>

              <div className="flex items-center gap-2">
                <button onClick={() => handleZoom(-0.1)} className="p-2 hover:bg-slate-100 rounded text-slate-600" title="缩小"><ZoomOut size={18} /></button>
                <span className="text-xs font-mono w-12 text-center">{Math.round(scale * 100)}%</span>
                <button onClick={() => handleZoom(0.1)} className="p-2 hover:bg-slate-100 rounded text-slate-600" title="放大"><ZoomIn size={18} /></button>
                <button onClick={resetView} className="p-2 hover:bg-slate-100 rounded text-slate-600 ml-1" title="适应屏幕"><Move size={18} /></button>
              </div>

              <div className="flex items-center gap-1 border-l border-slate-200 pl-4">
                 <button onClick={handleUndo} disabled={history.length === 0 || isProcessing} className="p-2 text-slate-600 hover:bg-slate-100 rounded disabled:opacity-30" title="撤销">
                  <Undo size={18} />
                </button>
                <button onClick={handleReset} disabled={isProcessing} className="p-2 text-slate-600 hover:bg-slate-100 rounded disabled:opacity-30" title="重置画布">
                  <RefreshCw size={18} />
                </button>
              </div>
              </>
            ) : (
              <div className="text-sm text-slate-400 italic">请先上传图片</div>
            )}
          </div>

          {/* Canvas Viewport */}
          <div 
            ref={containerRef}
            // Fix: Conditional logic now checks if image exists first
            className={`relative bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] bg-slate-100 flex-1 overflow-hidden cursor-${!image ? 'default' : (toolMode === 'pan' ? (isDragging ? 'grabbing' : 'grab') : 'none')}`} 
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            onMouseEnter={handleMouseEnter}
            onTouchStart={handleMouseDown}
            onTouchMove={handleMouseMove}
            onTouchEnd={handleMouseUp}
          >
            {/* Custom Brush Cursor */}
            {toolMode === 'brush' && showCursor && image && !isDragging && (
              <div 
                className="pointer-events-none absolute border-2 border-red-500 rounded-full z-50 mix-blend-difference"
                style={{ 
                  left: cursorPos.x, 
                  top: cursorPos.y,
                  width: brushSize * scale, 
                  height: brushSize * scale,
                  transform: 'translate(-50%, -50%)'
                }}
              />
            )}

            {!image ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 pointer-events-none">
                <ImageIcon className="w-16 h-16 mb-4 opacity-50" />
                <p className="text-lg font-medium">拖入或上传图片开始修复</p>
                <p className="text-sm mt-2 opacity-70">支持滚轮缩放与拖拽查看</p>
              </div>
            ) : (
              <div 
                className="origin-top-left transition-transform duration-75 ease-out will-change-transform"
                style={{ 
                  transform: `translate(${position.x}px, ${position.y}px) scale(${scale})` 
                }}
              >
                {/* Fix: Dynamically update cursor style on the canvas itself.
                   When in pan mode, we inherit or explicitly use grab/grabbing so the user can see the hand.
                */}
                <canvas
                  ref={canvasRef}
                  className="block shadow-2xl"
                  style={{ cursor: toolMode === 'brush' ? 'none' : (isDragging ? 'grabbing' : 'grab') }} 
                />
                
                {/* Processing Overlay inside the scaled context */}
                {isProcessing && (
                  <div className="absolute inset-0 z-50 bg-black/20 backdrop-blur-[1px] flex items-center justify-center">
                    <div className="bg-white/90 px-4 py-2 rounded-full shadow-lg flex items-center gap-2 transform -scale-[var(--inverse-scale)]">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                      <span className="font-medium text-slate-700 text-sm whitespace-nowrap">处理中...</span>
                    </div>
                  </div>
                )}
              </div>
            )}
            
            {/* Hidden Mask Canvas */}
            <canvas ref={maskCanvasRef} className="hidden" />
            
            {/* Floating Action Button for Process */}
            {image && !isProcessing && (
               <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30">
                 <button
                  onClick={processInpainting}
                  className="group flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white rounded-full font-bold shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all active:scale-95"
                >
                  <Eraser className="w-5 h-5" />
                  <span>一键消除水印</span>
                </button>
               </div>
            )}
          </div>
        </div>
        
        <div className="mt-2 text-center text-slate-400 text-xs shrink-0">
          <p>提示：使用滚轮可快速缩放，按住鼠标滚轮或切换到“拖拽模式”可移动画布。</p>
        </div>
      </div>
    </div>
  );
}