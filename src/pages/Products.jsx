import React, { useEffect, useState } from "react";
import { db } from "../lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";
import { Heart, X, Users } from "lucide-react";
import { cld } from "../utils/cloudinary";
import { useCart } from "../context/CartContext";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { pickLang } from "../utils/locales";
import { FEATURES } from "../config/features";

import CHOCOLATE from "../assets/categorias-productos/chocolate.png";
import VANILLA from "../assets/categorias-productos/vainilla.png";
import QUESO from "../assets/categorias-productos/queso.png";
import TRES_LECHES from "../assets/categorias-productos/tres-leches.png";
import CAFE from "../assets/categorias-productos/cafe.png";
import CLASICO from "../assets/categorias-productos/clasico.png";
import GELATINA from "../assets/categorias-productos/gelatina.png";
import SIN_AZUCAR from "../assets/categorias-productos/sin-azucar.png";
import GALLETERIA from "../assets/categorias-productos/galleteria.png";
import PANADERIA from "../assets/categorias-productos/panaderia.png";
import REPOSTERIA from "../assets/categorias-productos/reposteria.png";
import QR from "../assets/qr-menu.png";
import MENU from "../assets/menu-digital-pagina.pdf";
import VELAS from "../assets/categorias-productos/velas.png";
import LOGO_SIN_AZUCAR from "../assets/categorias-productos/sello-sinazucar.png";
import SELLO_SIN_AZUCAR from "../assets/categorias-productos/sello-sinazucar.png";
import SELLO_KETO from "../assets/categorias-productos/sello-keto.png";
import MenuQR from "../components/MenuQR";
import { QRCodeSVG } from "qrcode.react";

const PRODUCTS_CACHE_KEY = "petitplaisir:products_cache_v1";
const PRODUCTS_CACHE_TTL = 30 * 60 * 1000; // 30 minutos

export default function Products() {
  const { t, i18n } = useTranslation();
  const lang = i18n?.language || "es";

  const FAV_KEY = "petitplaisir:favorites";

  const QR_MENU = QR;
  const MENU_PDF = MENU;

  const [items, setItems] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [hydrated, setHydrated] = useState(false);
  const [activeCategory, setActiveCategory] = useState("productsAll");
  const [showFavs, setShowFavs] = useState(false);
  const [selected, setSelected] = useState(null);

  // Vitrinas (grid de categorías con imagen)
  const [showCategoryGrid, setShowCategoryGrid] = useState(true);

  const { addToCart } = useCart();

  const categories = [
    "productsAll",
    "productsChoco",
    "productsVainilla",
    "productsQueso",
    "productsTresLeches",
    "productsCafe",
    "productsClasico",
    "productsGelatina",
    "productsAzucar",
    "productsGalleteria",
    "productsPanaderia",
    "productsReposteria",
    "productsVelas",
  ];

  const CATEGORY_IMAGES = {
    productsChoco: CHOCOLATE,
    productsVainilla: VANILLA,
    productsQueso: QUESO,
    productsTresLeches: TRES_LECHES,
    productsCafe: CAFE,
    productsClasico: CLASICO,
    productsGelatina: GELATINA,
    productsAzucar: SIN_AZUCAR,
    productsGalleteria: GALLETERIA,
    productsPanaderia: PANADERIA,
    productsReposteria: REPOSTERIA,
    productsVelas: VELAS,
  };

  const categoryCards = categories
    .filter((k) => k !== "productsAll")
    .map((k) => ({
      key: k,
      label: t(`products.${k}`),
      img: CATEGORY_IMAGES[k] || "",
    }));

  useEffect(() => {
    let active = true;

    const loadProducts = async () => {
      try {
        const cachedRaw = sessionStorage.getItem(PRODUCTS_CACHE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (
            parsed?.timestamp &&
            Date.now() - parsed.timestamp < PRODUCTS_CACHE_TTL &&
            Array.isArray(parsed.data) &&
            parsed.data.length > 0
          ) {
            if (active) {
              setItems(parsed.data);
              setFiltered(parsed.data);
            }
            return;
          }
        }

        const snap = await getDocs(collection(db, "products"));
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        if (active) {
          setItems(docs);
          setFiltered(docs);
        }

        try {
          sessionStorage.setItem(
            PRODUCTS_CACHE_KEY,
            JSON.stringify({ timestamp: Date.now(), data: docs })
          );
        } catch (storageErr) {
          console.warn("No se pudo guardar caché de productos:", storageErr);
        }
      } catch (err) {
        console.error("Error cargando productos:", err);
      }
    };

    loadProducts();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FAV_KEY);
      if (saved) setFavorites(JSON.parse(saved));
    } catch (e) {
      console.warn("No se pudo leer favoritos:", e);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch (e) {
      console.warn("No se pudo guardar favoritos:", e);
    }
  }, [favorites, hydrated]);

  const filterByCategory = (catKey) => {
    setActiveCategory(catKey);
    setShowFavs(false);

    if (catKey === "productsAll") {
      setFiltered(items);
      setShowCategoryGrid(true);
      return;
    }

    setShowCategoryGrid(false);

    const translatedLabel = t(`products.${catKey}`);
    const next = items.filter((p) => {
      if (p.categoryKey) return p.categoryKey === catKey;
      return p.category === translatedLabel;
    });
    setFiltered(next);
  };

  const viewFavorites = () => {
    if (showFavs) {
      setFiltered(items);
      setShowFavs(false);
      setActiveCategory("productsAll");
      setShowCategoryGrid(true);
    } else {
      setFiltered(items.filter((p) => favorites.includes(p.id)));
      setShowFavs(true);
      setActiveCategory("");
      setShowCategoryGrid(false);
    }
  };

  const titleOf = (p) => pickLang(p.title, lang);
  const descOf = (p) => pickLang(p.desc, lang);
  const categoryLabelOf = (p) => p.category || "";

  // Helper para leer rendimiento/porciones desde Firestore
  const portionOf = (p) => {
    const raw = p.portion || p.rendimiento || p.yield;
    if (!raw) return "";
    if (typeof raw === "string") return raw.trim();
    if (typeof raw === "object") {
      return (raw[lang] || raw.es || raw.en || "").trim();
    }
    return String(raw).trim();
  };

  const priceOptionsOf = (p) => {
    if (Array.isArray(p.prices) && p.prices.length) {
      return p.prices
        .filter((x) => x && x.label && typeof x.amount !== "undefined")
        .map((x) => ({ label: String(x.label), amount: Number(x.amount) || 0 }));
    }
    const opts = [];
    if (typeof p.priceUnit !== "undefined" && p.priceUnit !== null) {
      opts.push({ label: t("products.productsPieza", "Pieza"), amount: Number(p.priceUnit) || 0 });
    }
    if (typeof p.priceKilo !== "undefined" && p.priceKilo !== null) {
      opts.push({ label: t("products.productsKilo", "Kilo"), amount: Number(p.priceKilo) || 0 });
    }
    return opts;
  };

  const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;

  return (
    <main className="bg-cream min-h-[calc(100vh-80px)] pt-[88px] px-4 sm:px-6 lg:px-12 pb-6">
      {/* Header con QR */}
      <div className="max-w-6xl mx-auto mb-10">
        <div className="grid items-center gap-6 md:grid-cols-[1fr_220px]">
          <div className="flex flex-col items-center">
            <h1 className="font-agend font-bold text-3xl text-wine text-center mb-4">
              {t("products.productsTitle")}
            </h1>
            <p className="font-maison neue text-center text-wineDark/70 max-w-xl">
              {t("products.productsDescription")}
            </p>
          </div>

          <div className="flex justify-center md:justify-end">
            <a
              href="https://res.cloudinary.com/drdabinip/image/upload/v1793219396/jrey7w2fjozx4ioufpb4.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col items-center"
              title="Abrir menú"
            >
              <div className="w-40 h-40 md:w-48 md:h-48 p-2.5 bg-cream rounded-xl border border-wine/20 shadow-sm group-hover:shadow-md transition flex items-center justify-center">
                <QRCodeSVG
                  value="https://res.cloudinary.com/drdabinip/image/upload/v1793219396/jrey7w2fjozx4ioufpb4.pdf"
                  size={170}
                  level="H"
                  bgColor="#F4E6D4"
                  fgColor="#4A1E2D"
                  className="w-full h-full"
                  imageSettings={{
                    src: "/logo.png",
                    height: 40,
                    width: 40,
                    excavate: true,
                  }}
                />
              </div>
              <p className="text-xs text-wineDark/70 text-center mt-2 group-hover:text-wine transition">
                Escanea para ver el menú
              </p>
            </a>
          </div>
        </div>
      </div>

      {/* Grid de categorías (vitrinas) */}
      {showCategoryGrid && (
        <div className="max-w-6xl mx-auto mb-10">
          <div className="font-maison neue grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {categoryCards.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => filterByCategory(cat.key)}
                className="group text-left border rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition bg-white"
                aria-label={`Abrir categoría ${cat.label}`}
              >
                <div className="relative">
                  <img
                    src={cat.img}
                    alt={cat.label}
                    className="w-full aspect-[4/3] object-cover bg-cream group-hover:scale-[1.02] transition-transform"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                    <h3 className="text-white text-2xl font-semibold tracking-wide px-4 text-center">
                      {cat.label}
                    </h3>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Botones de filtros */}
      {!showCategoryGrid && (
        <div className="font-maison neue flex flex-wrap justify-center gap-3 mb-8">
          {categories.map((catKey) => (
            <button
              key={catKey}
              onClick={() => filterByCategory(catKey)}
              className={`bg-cream px-4 py-2 rounded-full border transition font-medium ${
                activeCategory === catKey ? "bg-red text-white border-red" : "border-wine/30 text-wine hover:bg-rose"
              }`}
            >
              {t(`products.${catKey}`)}
            </button>
          ))}

          <button
            onClick={viewFavorites}
            className={`bg-cream px-4 py-2 rounded-full border transition font-medium flex items-center gap-2 ${
              showFavs ? "bg-red text-white border-red" : "border-wine/30 text-wine hover:bg-rose"
            }`}
          >
            <Heart size={18} className={showFavs ? "fill-white" : "fill-none text-red"} />
            {showFavs ? t("products.productsAll") : t("products.productsFav")}
          </button>
        </div>
      )}

      {!showCategoryGrid && activeCategory === "productsAzucar" && (
        <div className="max-w-6xl mx-auto mb-10">
          <div className="bg-cream rounded-2xl">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="flex flex-wrap justify-center items-center gap-5 mt-2">
                <img
                  src={SELLO_SIN_AZUCAR}
                  alt="Sello Sin Azúcar"
                  className="w-28 h-28 sm:w-30 sm:h-30 object-contain"
                />
                <img
                  src={SELLO_KETO}
                  alt="Sello Keto"
                  className="w-28 h-28 sm:w-30 sm:h-30 object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lista de productos */}
      {!showCategoryGrid && (
        <>
          {filtered.length === 0 ? (
            <p className="text-center text-wineDark flex-1 flex items-center justify-center">
              {t("products.productsNoItems", "No hay productos en esta categoría todavía.")}
            </p>
          ) : (
            <AnimatePresence>
              <motion.div
                layout
                className="font-maison neue grid flex-1 sm:grid-cols-2 lg:grid-cols-3 gap-8"
                style={{ minHeight: 0 }}
              >
                {filtered.map((p) => {
                  const title = titleOf(p);
                  const desc = descOf(p);
                  const catLabel = categoryLabelOf(p);
                  const portion = portionOf(p);
                  const options = priceOptionsOf(p);

                  const defaultOption =
                    options[0] || { label: t("products.productsPieza", "Pieza"), amount: Number(p.priceUnit) || 0 };

                  return (
                    <motion.div
                      key={p.id}
                      layout
                      initial={{ opacity: 0, y: 30 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 20 }}
                      transition={{ duration: 0.3 }}
                      className="border rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition relative bg-white flex flex-col justify-between"
                    >
                      {/* Imagen */}
                      <div className="relative">
                        <img
                          src={cld(p.img, { w: 900, h: 675, ar: "4:3", fit: "fill", g: "auto" })}
                          srcSet={[
                            `${cld(p.img, { w: 480, h: 360, ar: "4:3", fit: "fill", g: "auto" })} 480w`,
                            `${cld(p.img, { w: 768, h: 576, ar: "4:3", fit: "fill", g: "auto" })} 768w`,
                            `${cld(p.img, { w: 1200, h: 900, ar: "4:3", fit: "fill", g: "auto" })} 1200w`,
                          ].join(", ")}
                          sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
                          alt={title || "Producto"}
                          className="w-full aspect-[4/3] object-cover bg-cream"
                          loading="lazy"
                          decoding="async"
                        />

                        <motion.button
                          whileTap={{ scale: 0.8 }}
                          animate={{ scale: favorites.includes(p.id) ? [1, 1.3, 1] : 1 }}
                          transition={{ duration: 0.3 }}
                          onClick={() =>
                            setFavorites((prev) =>
                              prev.includes(p.id) ? prev.filter((fid) => fid !== p.id) : [...prev, p.id]
                            )
                          }
                          className="absolute top-3 right-3 bg-white/80 backdrop-blur-sm p-2 rounded-full hover:scale-110 transition"
                        >
                          <Heart size={22} className={favorites.includes(p.id) ? "text-red fill-red" : "text-wine"} />
                        </motion.button>
                      </div>

                      {/* Detalles */}
                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="font-semibold text-wine text-lg">{title}</h3>
                          <p className="text-wineDark/80 text-sm mt-1 mb-2 line-clamp-2">{desc}</p>

                          {/* Rendimiento / Personas */}
                          {portion && (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 mb-3 rounded-md bg-rose/20 text-wine border border-rose/30 text-xs font-medium">
                              <Users size={14} className="text-red flex-shrink-0" />
                              <span>{t("products.yield", "Rendimiento")}: {portion}</span>
                            </div>
                          )}

                          {/* Precios flexibles */}
                          <div className="text-wineDark text-sm space-y-1">
                            {options.length ? (
                              options.slice(0, 3).map((op, idx) => (
                                <p key={idx}>
                                  <strong className="text-red">{op.label}:</strong> {fmt(op.amount)}
                                </p>
                              ))
                            ) : (
                              <p className="text-wineDark/60">Precio no disponible</p>
                            )}
                            {options.length > 3 ? (
                              <p className="text-xs text-wineDark/60">+ {options.length - 3} opciones más</p>
                            ) : null}
                          </div>
                        </div>

                        <div className="mt-4 flex justify-between items-center gap-2 pt-2 border-t border-stone-100">
                          <span className="text-xs text-wineDark/70 truncate max-w-[130px]">{catLabel}</span>

                          <div className="flex items-center gap-2">
                            {FEATURES.onlineCheckout && (
                              <button
                                onClick={() => setSelected(p)}
                                className="bg-red text-white px-3 py-1 rounded-lg hover:opacity-90 transition text-sm"
                              >
                                {t("products.productsButton")}
                              </button>
                            )}

                            {FEATURES.onlineCheckout && (
                              <button
                                onClick={() => {
                                  addToCart({
                                    id: p.id,
                                    title: title || "Producto",
                                    price: defaultOption.amount,
                                    img: p.img,
                                    options: { variantLabel: defaultOption.label },
                                  });
                                  toast.success(`"${title || "Producto"}" agregado 🛒`, { autoClose: 1500 });
                                }}
                                className="bg-red text-cream px-4 py-1 rounded-lg hover:scale-105 transition-transform text-sm shadow-md"
                                title="Agregar al carrito"
                              >
                                🛒
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          )}
        </>
      )}

      {/* Modal */}
      <AnimatePresence>
        {selected && (
          <ProductModal
            product={selected}
            lang={lang}
            t={t}
            onClose={() => setSelected(null)}
            addToCart={addToCart}
            titleOf={titleOf}
            descOf={descOf}
            portionOf={portionOf}
            priceOptionsOf={priceOptionsOf}
          />
        )}
      </AnimatePresence>
    </main>
  );
}

function ProductModal({ product, lang, t, onClose, addToCart, titleOf, descOf, portionOf, priceOptionsOf }) {
  const title = titleOf(product);
  const desc = descOf(product);
  const portion = portionOf(product);
  const options = priceOptionsOf(product);
  const [picked, setPicked] = useState(options[0] || null);

  const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;

  useEffect(() => {
    setPicked(options[0] || null);
  }, [product?.id]);

  return (
    <motion.div
      className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="bg-white rounded-2xl max-w-md w-full p-6 relative overflow-hidden shadow-xl"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-3 right-3 text-wine hover:text-red">
          <X size={22} />
        </button>

        <img
          src={cld(product.img, { w: 1200, h: 900, ar: "4:3", fit: "fill", g: "auto" })}
          alt={title || "Producto"}
          className="w-full aspect-[4/3] object-cover rounded-lg mb-4 bg-cream"
          loading="eager"
          decoding="async"
        />

        <h2 className="text-2xl font-display text-wine mb-2">{title}</h2>
        <p className="text-wineDark/80 text-sm mb-3">{desc}</p>

        {/* Rendimiento / Personas dentro del Modal */}
        {portion && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 mb-4 rounded-lg bg-rose/20 text-wine border border-rose/30 text-xs font-semibold">
            <Users size={16} className="text-red flex-shrink-0" />
            <span>{t("products.yield", "Rendimiento")}: {portion}</span>
          </div>
        )}

        {/* Selector de variante */}
        {options.length ? (
          <div className="space-y-2 mb-4">
            <p className="text-sm text-wine font-semibold">Selecciona presentación:</p>
            <div className="grid grid-cols-1 gap-2">
              {options.map((op, idx) => {
                const active = picked?.label === op.label;
                return (
                  <button
                    key={idx}
                    onClick={() => setPicked(op)}
                    className={`text-left px-3 py-2 rounded-lg border transition ${
                      active ? "border-red bg-rose/20" : "border-wine/20 hover:bg-rose/10"
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-wine">{op.label}</span>
                      <span className="font-semibold text-wine">{fmt(op.amount)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-sm text-wineDark/70 mb-4">Precio no disponible.</p>
        )}

        <button
          disabled={!picked}
          onClick={() => {
            addToCart({
              id: product.id,
              title: title || "Producto",
              price: picked?.amount || 0,
              img: product.img,
              options: { variantLabel: picked?.label || "" },
            });
            onClose();
          }}
          className="bg-red text-cream px-4 py-2 rounded-lg hover:opacity-90 transition w-full disabled:opacity-50"
        >
          Agregar al carrito 🛒
        </button>
      </motion.div>
    </motion.div>
  );
}