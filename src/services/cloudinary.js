import API from "./api.js";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function validarArchivoImagen(file) {
  if (!file || !ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Selecciona una imagen JPG, PNG o WebP.");
  }
  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error("La imagen no puede superar los 5 MB.");
  }
}

async function subirImagenCloudinary(file, signaturePath) {
  validarArchivoImagen(file);

  const { data: signature } = await API.post(signaturePath);
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signature.apiKey);
  formData.append("timestamp", String(signature.timestamp));
  formData.append("signature", signature.signature);
  formData.append("folder", signature.folder);
  if (signature.uploadPreset) {
    formData.append("upload_preset", signature.uploadPreset);
  }

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`,
    { method: "POST", body: formData },
  );
  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.error?.message || "Cloudinary no pudo guardar la imagen.",
    );
  }
  if (
    typeof result.secure_url !== "string" ||
    !result.secure_url.startsWith("https://res.cloudinary.com/")
  ) {
    throw new Error("Cloudinary devolvió una URL de imagen inválida.");
  }

  return result.secure_url;
}

export function subirImagenProducto(file) {
  return subirImagenCloudinary(file, "/api/v1/uploads/cloudinary-signature");
}

export function subirFotoPerfil(file) {
  return subirImagenCloudinary(
    file,
    "/api/v1/uploads/cloudinary-signature/profile",
  );
}
