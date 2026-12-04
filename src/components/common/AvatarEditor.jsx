import { useEffect, useRef, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { Button, Modal } from "./ui.jsx";

const VIEW_SIZE = 320;
const OUTPUT_SIZE = 512;

function getBaseScale(image) {
  return Math.max(
    VIEW_SIZE / image.naturalWidth,
    VIEW_SIZE / image.naturalHeight,
  );
}

function limitOffset(offset, drawnSize) {
  return Math.max(VIEW_SIZE - drawnSize, Math.min(0, offset));
}

function centeredPosition(image, zoom = 1) {
  const scale = getBaseScale(image) * zoom;
  return {
    x: (VIEW_SIZE - image.naturalWidth * scale) / 2,
    y: (VIEW_SIZE - image.naturalHeight * scale) / 2,
  };
}

export default function AvatarEditor({
  file,
  isUploading,
  onClose,
  onConfirm,
}) {
  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const dragRef = useRef(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const busy = isUploading || isProcessing;

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    let active = true;

    setImageLoaded(false);
    setImageError("");
    setZoom(1);
    setPosition({ x: 0, y: 0 });

    image.onload = () => {
      if (!active) return;
      imageRef.current = image;
      setPosition(centeredPosition(image));
      setImageLoaded(true);
    };
    image.onerror = () => {
      if (!active) return;
      imageRef.current = null;
      setImageError("El archivo seleccionado no contiene una imagen válida.");
    };
    image.src = objectUrl;

    return () => {
      active = false;
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(objectUrl);
      imageRef.current = null;
    };
  }, [file]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const image = imageRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !imageLoaded || !image) return;

    const scale = getBaseScale(image) * zoom;
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;

    context.clearRect(0, 0, VIEW_SIZE, VIEW_SIZE);
    context.save();
    context.beginPath();
    context.arc(VIEW_SIZE / 2, VIEW_SIZE / 2, VIEW_SIZE / 2, 0, Math.PI * 2);
    context.clip();
    context.drawImage(image, position.x, position.y, width, height);
    context.restore();
  }, [imageLoaded, position, zoom]);

  function handleZoomChange(event) {
    const nextZoom = Number(event.target.value);
    const image = imageRef.current;
    if (!image) return;

    const previousScale = getBaseScale(image) * zoom;
    const nextScale = getBaseScale(image) * nextZoom;
    const centerImageX = (VIEW_SIZE / 2 - position.x) / previousScale;
    const centerImageY = (VIEW_SIZE / 2 - position.y) / previousScale;
    const nextWidth = image.naturalWidth * nextScale;
    const nextHeight = image.naturalHeight * nextScale;

    setPosition({
      x: limitOffset(VIEW_SIZE / 2 - centerImageX * nextScale, nextWidth),
      y: limitOffset(VIEW_SIZE / 2 - centerImageY * nextScale, nextHeight),
    });
    setZoom(nextZoom);
  }

  function handlePointerDown(event) {
    if (!imageLoaded || event.button !== 0) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY };
    setIsDragging(true);
  }

  function handlePointerMove(event) {
    if (!dragRef.current) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const deltaX =
      ((event.clientX - dragRef.current.x) * VIEW_SIZE) / bounds.width;
    const deltaY =
      ((event.clientY - dragRef.current.y) * VIEW_SIZE) / bounds.height;
    const image = imageRef.current;
    if (!image) return;

    const scale = getBaseScale(image) * zoom;
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    dragRef.current = { x: event.clientX, y: event.clientY };
    setPosition((current) => ({
      x: limitOffset(current.x + deltaX, width),
      y: limitOffset(current.y + deltaY, height),
    }));
  }

  function stopDragging() {
    dragRef.current = null;
    setIsDragging(false);
  }

  async function handleConfirm() {
    const image = imageRef.current;
    if (!image || !imageLoaded || busy) return;

    setIsProcessing(true);
    setImageError("");
    let saved = false;
    try {
      const output = document.createElement("canvas");
      output.width = OUTPUT_SIZE;
      output.height = OUTPUT_SIZE;
      const context = output.getContext("2d");
      if (!context) {
        throw new Error("No se pudo preparar la imagen recortada.");
      }

      const scale = getBaseScale(image) * zoom;
      const factor = OUTPUT_SIZE / VIEW_SIZE;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        image,
        position.x * factor,
        position.y * factor,
        image.naturalWidth * scale * factor,
        image.naturalHeight * scale * factor,
      );

      const blob = await new Promise((resolve, reject) => {
        output.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error("No se pudo generar la imagen recortada."));
          },
          "image/jpeg",
          0.9,
        );
      });
      const croppedFile = new File([blob], "foto-perfil.jpg", {
        type: "image/jpeg",
      });
      saved = await onConfirm(croppedFile);
    } catch (error) {
      setImageError(error.message || "No se pudo procesar la imagen.");
    } finally {
      setIsProcessing(false);
    }

    if (saved) onClose();
  }

  return (
    <Modal
      isOpen
      onClose={busy ? () => {} : onClose}
      title="Ajusta tu foto de perfil"
      size="md"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            disabled={!imageLoaded || Boolean(imageError) || busy}
          >
            <Check size={16} />
            {isUploading
              ? "Subiendo..."
              : isProcessing
                ? "Preparando..."
                : "Guardar foto"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center gap-5">
        <p className="text-center text-sm text-oro-brown">
          Arrastra la imagen para encuadrarla y usa el control para acercar o
          alejar.
        </p>
        <div className="rounded-full bg-oro-cream p-2 shadow-[0_18px_48px_rgba(62,39,35,0.2)] ring-1 ring-oro-light">
          <canvas
            ref={canvasRef}
            width={VIEW_SIZE}
            height={VIEW_SIZE}
            aria-label="Vista circular del recorte de la foto"
            className={`block h-64 w-64 rounded-full bg-oro-light/40 shadow-inner touch-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDragging}
            onPointerCancel={stopDragging}
          />
        </div>
        {!imageLoaded && !imageError && (
          <p className="text-sm text-oro-brown">Preparando vista previa...</p>
        )}
        {imageError && (
          <p role="alert" className="text-sm font-medium text-oro-red">
            {imageError}
          </p>
        )}
        <div className="flex w-full max-w-sm items-center gap-3">
          <Minus size={16} className="text-oro-brown" />
          <input
            type="range"
            min="1"
            max="3"
            step="0.01"
            value={zoom}
            onChange={handleZoomChange}
            disabled={!imageLoaded || busy}
            aria-label="Zoom de la foto"
            className="w-full accent-oro-gold"
          />
          <Plus size={16} className="text-oro-brown" />
        </div>
      </div>
    </Modal>
  );
}
