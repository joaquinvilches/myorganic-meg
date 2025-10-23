'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Trash2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { saveAs } from 'file-saver';

/* ===========================
   Store de persistencia (API)
   =========================== */
function useCreacionStore(userKey) {
  const API_BASE =
    process.env.NODE_ENV === 'development'
      ? 'http://localhost:3001'
      : '';

  const [data, setDataState] = useState({ 
    clientes: [], 
    cotizaciones: [], 
    ordenesCompra: [],
    ordenesTrabajo: [] // ✅ NUEVO
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userKey) return;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/creacion?key=${encodeURIComponent(userKey)}`);
        if (!res.ok) {
          const txt = await res.text();
          console.error('GET /api/creacion no OK:', res.status, txt);
          return;
        }
        const json = await res.json();
        // ✅ Asegurar que siempre tenga ordenesTrabajo
        setDataState({
          clientes: json.clientes || [],
          cotizaciones: json.cotizaciones || [],
          ordenesCompra: json.ordenesCompra || [],
          ordenesTrabajo: json.ordenesTrabajo || []
        });
      } catch (e) {
        console.error('Error al cargar datos de creación:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, [userKey, API_BASE]);

  const saveData = useCallback(async (newData) => {
    if (!userKey) {
      console.error('❌ userKey es null/undefined');
      return;
    }
    
    if (!newData) {
      console.error('❌ newData es null/undefined');
      return;
    }

    // ✅ Actualizar estructura esperada
    const expectedKeys = ['clientes', 'cotizaciones', 'ordenesCompra', 'ordenesTrabajo'];
    const hasRequired = expectedKeys.every(k => k in newData);
    if (!hasRequired) {
      console.error('❌ newData no tiene la estructura esperada:', newData);
      return;
    }
    
    const payload = {
      data: newData
    };
    
    console.log('═══════════════════════════════════════');
    console.log('📤 FRONTEND - Preparando envío');
    console.log('📤 userKey:', userKey);
    console.log('📤 newData:', newData);
    console.log('📤 payload:', payload);
    console.log('═══════════════════════════════════════');
    
    try {
      const url = `${API_BASE}/api/creacion?key=${encodeURIComponent(userKey)}`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });
      
      console.log('📥 Status recibido:', response.status);
      
      if (!response.ok) {
        const txt = await response.text();
        console.error('❌ Respuesta no OK:', response.status, txt);
        throw new Error(`Error ${response.status}: ${txt}`);
      }
      
      const result = await response.json();
      console.log('✅ Respuesta exitosa:', result);
      
      setDataState(newData);
      console.log('✅ Estado local actualizado');
      
    } catch (e) {
      console.error('❌ Error completo:', e);
      alert(`Error al guardar: ${e.message}`);
    }
  }, [userKey, API_BASE]);

  return { data, setData: saveData, loading };
}

/* ===========================
   Utilidades
   =========================== */
const uid = () => Math.random().toString(36).slice(2, 9);
const todayISO = () => new Date().toISOString().slice(0,10);
const CLP = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" });
const fmtMoney = (n) => CLP.format(Math.round(Number(n || 0)));

/* ===========================
   Configuración de marca por usuario
   =========================== */
const getBrandConfig = (user) => {
  const isMeg = user === "meg" || user === null;
  return {
    primaryColor: isMeg ? "#ff6600" : "#2563eb",
    accentColor: isMeg ? "#ff7a26" : "#3b82f6",
    logo: isMeg ? "/logo-meg.png" : "/logo-myorganic.png",
    name: isMeg ? "MEG Industrial" : "MyOrganic",
  };
};

/* ===========================
   Página principal
   =========================== */
export default function CreacionPage() {
  const [activeTab, setActiveTab] = useState("clientes");
  const [user, setUser] = useState(null);

  useEffect(() => {
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('app-user') : null;
    setUser(storedUser);
  }, []);

  const { data, setData, loading } = useCreacionStore(user || undefined);

  const [nuevoCliente, setNuevoCliente] = useState({
    nombre: "", empresa: "", rut: "", direccion: "", ciudad: "", telefono: "", correo: ""
  });

  const clientes = data.clientes || [];
  const cotizaciones = data.cotizaciones || [];
  const ordenesCompra = data.ordenesCompra || [];
  const ordenesTrabajo = data.ordenesTrabajo || []; // ✅ NUEVO

  const [editRef, setEditRef] = useState(null);

  // Estados de filtros
  const [filtrosCot, setFiltrosCot] = useState({
    cliente: "", rut: "", desde: "", hasta: "",
  });

  const [filtrosOC, setFiltrosOC] = useState({
    cliente: "", rut: "", desde: "", hasta: "",
  });

  // ✅ NUEVO: Filtros para OT
  const [filtrosOT, setFiltrosOT] = useState({
    cliente: "", rut: "", desde: "", hasta: "",
  });

  // Estados de paginación
  const [paginaCot, setPaginaCot] = useState(1);
  const [paginaOC, setPaginaOC] = useState(1);
  const [paginaOT, setPaginaOT] = useState(1); // ✅ NUEVO
  const ITEMS_POR_PAGINA = 9;

  const documentoActual = useMemo(() => {
    if (!editRef) return null;
    let list = [];
    if (editRef.tipo === "cotizacion") list = cotizaciones;
    else if (editRef.tipo === "orden_compra") list = ordenesCompra;
    else if (editRef.tipo === "orden_trabajo") list = ordenesTrabajo; // ✅ NUEVO
    return list.find(d => d.id === editRef.id) || null;
  }, [editRef, cotizaciones, ordenesCompra, ordenesTrabajo]);

  /* ===== Acciones clientes ===== */
  const agregarCliente = () => {
    if (!nuevoCliente.nombre || !nuevoCliente.empresa || !nuevoCliente.rut) {
      alert("Ingresa nombre, empresa y RUT");
      return;
    }
    const cliente = { ...nuevoCliente, id: uid() };
    setData({
      ...data,
      clientes: [...data.clientes, cliente]
    });
    setNuevoCliente({ nombre: "", empresa: "", rut: "", direccion: "", ciudad: "", telefono: "", correo: "" });
  };

  const eliminarCliente = (id) => {
    setData({
      ...data,
      clientes: data.clientes.filter(c => c.id !== id)
    });
  };

  /* ===== Acciones documentos ===== */
  const crearDocumento = (tipo) => {
    const lista = 
      tipo === "cotizacion" ? cotizaciones : 
      tipo === "orden_compra" ? ordenesCompra : 
      ordenesTrabajo;
    
    const prefix = 
      tipo === "cotizacion" ? "COT" : 
      tipo === "orden_compra" ? "OC" : 
      "OT";
    
    const year = new Date().getFullYear();
    
    const numeros = lista
      .map(doc => {
        const match = doc.numero?.match(new RegExp(`${prefix}-${year}-(\\d+)`));
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter(n => n > 0);
    
    const siguienteNumero = numeros.length > 0 ? Math.max(...numeros) + 1 : 1;
    const numeroAutomatico = `${prefix}-${year}-${String(siguienteNumero).padStart(3, '0')}`;

    const documento = {
      id: uid(),
      tipo,
      numero: numeroAutomatico,
      fecha: todayISO(),
      cliente: null,
      items: [{ id: uid(), codigo: "", cantidad: 1, descripcion: "", precioUnitario: 0, valorTotal: 0 }],
      comentarios: "",
      totalNeto: 0,
      // ✅ NUEVO: Campos personalizables
      incluye: "Precios sin IVA",
      faena: "Interior de planta Generación",
      nota: "4 días hábiles de trabajo y con bloqueos de seguridad requeridos para la faena",
      formaPago: "45 DÍAS HÁBILES CONTRA ORDEN DE COMPRA",
      // ✅ NUEVO: Para OT, referencia a cotización
      cotizacionId: tipo === "orden_trabajo" ? null : undefined
    };
    
    if (tipo === "cotizacion") {
      setData({
        ...data,
        cotizaciones: [...data.cotizaciones, documento]
      });
    } else if (tipo === "orden_compra") {
      setData({
        ...data,
        ordenesCompra: [...data.ordenesCompra, documento]
      });
    } else if (tipo === "orden_trabajo") {
      // ✅ Validar que haya cotizaciones
      if (cotizaciones.length === 0) {
        alert("Primero debes crear al menos una cotización antes de crear una Orden de Trabajo");
        return;
      }
      setData({
        ...data,
        ordenesTrabajo: [...data.ordenesTrabajo, documento]
      });
    }
  };
  
  function guardarDocumentoDesdeEditor(docActualizado) {
    if (!docActualizado || !docActualizado.id || !docActualizado.tipo) return;

    const nuevasCotizaciones = data.cotizaciones.map(d =>
      d.id === docActualizado.id ? docActualizado : d
    );
    const nuevasOrdenes = data.ordenesCompra.map(d =>
      d.id === docActualizado.id ? docActualizado : d
    );
    const nuevasOT = data.ordenesTrabajo.map(d =>
      d.id === docActualizado.id ? docActualizado : d
    );

    setData({
      ...data,
      cotizaciones: docActualizado.tipo === "cotizacion" ? nuevasCotizaciones : data.cotizaciones,
      ordenesCompra: docActualizado.tipo === "orden_compra" ? nuevasOrdenes : data.ordenesCompra,
      ordenesTrabajo: docActualizado.tipo === "orden_trabajo" ? nuevasOT : data.ordenesTrabajo,
    });
  }

  const eliminarDocumento = (id, tipo) => {
    if (!confirm('¿Estás seguro de eliminar este documento? Esta acción no se puede deshacer.')) {
      return;
    }

    if (tipo === "cotizacion") {
      setData({
        ...data,
        cotizaciones: data.cotizaciones.filter(c => c.id !== id)
      });
    } else if (tipo === "orden_compra") {
      setData({
        ...data,
        ordenesCompra: data.ordenesCompra.filter(oc => oc.id !== id)
      });
    } else if (tipo === "orden_trabajo") {
      setData({
        ...data,
        ordenesTrabajo: data.ordenesTrabajo.filter(ot => ot.id !== id)
      });
    }
  };

  /* ===== Exportar PDF ===== */
  const exportarPDF = async (documento) => {
    try {
      const pdfDoc = await PDFDocument.create();

      const A4 = { w: 595.28, h: 841.89 };
      const margin = 50;
      const line = 16;

      const pageAdd = () => pdfDoc.addPage([A4.w, A4.h]);

      let page = pageAdd();
      let { width, height } = page.getSize();
      let y = height - margin;

      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const textWidth = (t, s, f = font) => f.widthOfTextAtSize(String(t ?? ""), s);
      
      const drawRight = (p, txt, xRight, yy, size = 11, f = font, color = rgb(0,0,0)) => {
        const w = textWidth(txt, size, f);
        p.drawText(String(txt ?? ""), { x: xRight - w, y: yy, size, font: f, color });
      };
      
      const wrapText = (txt, maxWidth, size, f = font) => {
        const raw = String(txt ?? "").replace(/\s+/g, " ").trim();
        if (!raw) return ["—"];
        const words = raw.split(" ");
        const lines = [];
        let cur = "";
        for (const w of words) {
          const test = cur ? cur + " " + w : w;
          if (textWidth(test, size, f) <= maxWidth) {
            cur = test;
          } else {
            if (cur) lines.push(cur);
            cur = w;
          }
        }
        if (cur) lines.push(cur);
        return lines;
      };

      const ensureSpace = (h, withTableHeader = false) => {
        if (y - h < margin + 50) {
          page = pageAdd();
          ({ width, height } = page.getSize());
          y = height - margin;
          drawHeaderBar();
          if (withTableHeader) drawTableHeader();
        }
      };

      const currentUser = typeof window !== "undefined" ? localStorage.getItem("app-user") : null;
      const isMyOrganic = currentUser === "myorganic";
      
      const labelTipo = 
        documento.tipo === "cotizacion" ? "Cotización" : 
        documento.tipo === "orden_compra" ? "Orden de Compra" :
        "Orden de Trabajo"; // ✅ NUEVO

      const empresaData = isMyOrganic
        ? {
            rut: "78.031.788 - 4",
            direccion: "Andrés de Alcázar 356 OF 603, Edificio Alcázar",
            ciudad: "Rancagua",
            telefono: "+56 9 30782884",
            logoPath: "/logo-myorganic.png",
          }
        : {
            rut: "77.427.875-3",
            direccion: "Av. Apoquindo 6410",
            ciudad: "Las Condes, Santiago",
            telefono: "+56 9 30782884",
            logoPath: "/logo-meg.png",
          };

      let logoImg = null;
      try {
        const baseURL = typeof window !== "undefined" ? window.location.origin : "";
        const resp = await fetch(`${baseURL}${empresaData.logoPath}`);
        const bytes = await resp.arrayBuffer();
        
        const isPng = empresaData.logoPath.toLowerCase().endsWith('.png');
        logoImg = isPng 
          ? await pdfDoc.embedPng(bytes)
          : await pdfDoc.embedJpg(bytes);
      } catch (e) {
        console.warn("No se pudo cargar el logo:", e);
      }

      const drawHeaderBar = () => {
        const startY = y;
        
        if (logoImg) {
          const maxW = 120;
          const maxH = 60;
          const imgRatio = logoImg.width / logoImg.height;
          
          let wLogo, hLogo;
          if (imgRatio > maxW / maxH) {
            wLogo = maxW;
            hLogo = maxW / imgRatio;
          } else {
            hLogo = maxH;
            wLogo = maxH * imgRatio;
          }
          
          page.drawImage(logoImg, { 
            x: margin, 
            y: y - hLogo + 15,
            width: wLogo, 
            height: hLogo 
          });
        }

        page.drawText(labelTipo, { 
          x: width - margin - textWidth(labelTipo, 18, bold), 
          y: y, 
          size: 18, 
          font: bold,
          color: rgb(0.2, 0.2, 0.2)
        });
        
        y -= line * 1.2;
        
        if (documento.numero) {
          const numText = `N° ${documento.numero}`;
          page.drawText(numText, { 
            x: width - margin - textWidth(numText, 12, bold), 
            y: y, 
            size: 12, 
            font: bold,
            color: rgb(0.4, 0.4, 0.4)
          });
        }
        
        y -= line * 1.5;
        
        page.drawLine({
          start: { x: margin, y },
          end: { x: width - margin, y },
          thickness: 1.5,
          color: rgb(1, 0.4, 0),
        });
        
        y -= line;
      };

      drawHeaderBar();

      const small = 10;
      const empresaX = margin;
      const infoY = y;
      
      page.drawText("DATOS DE LA EMPRESA", { 
        x: empresaX, 
        y, 
        size: 11, 
        font: bold,
        color: rgb(0.3, 0.3, 0.3)
      });
      y -= line * 1.2;
      
      page.drawText(`RUT: ${empresaData.rut}`, { x: empresaX, y, size: small, font });
      y -= line;
      page.drawText(`Dirección: ${empresaData.direccion}`, { x: empresaX, y, size: small, font });
      y -= line;
      page.drawText(`Ciudad: ${empresaData.ciudad}`, { x: empresaX, y, size: small, font });
      y -= line;
      page.drawText(`Teléfono: ${empresaData.telefono}`, { x: empresaX, y, size: small, font });
      
      const fechaY = infoY;
      page.drawText("FECHA DE EMISIÓN", { 
        x: width - margin - textWidth("FECHA DE EMISIÓN", 11, bold), 
        y: fechaY, 
        size: 11, 
        font: bold,
        color: rgb(0.3, 0.3, 0.3)
      });
      const fechaText = documento.fecha || todayISO();
      page.drawText(fechaText, { 
        x: width - margin - textWidth(fechaText, small, font), 
        y: fechaY - line * 1.2, 
        size: small, 
        font 
      });
      
      y -= line * 2;

      // ✅ NUEVO: Si es OT, mostrar cotización relacionada
      if (documento.tipo === "orden_trabajo" && documento.cotizacionId) {
        const cotRelacionada = cotizaciones.find(c => c.id === documento.cotizacionId);
        if (cotRelacionada) {
          ensureSpace(line * 3);
          
          page.drawText("BASADO EN COTIZACIÓN:", { 
            x: margin, 
            y, 
            size: 11, 
            font: bold, 
            color: rgb(0.3, 0.3, 0.3) 
          });
          y -= line * 1.2;
          
          page.drawText(`N° ${cotRelacionada.numero || cotRelacionada.id.slice(0, 6)}`, { 
            x: margin, 
            y, 
            size: small, 
            font,
            color: rgb(0.2, 0.2, 0.2)
          });
          y -= line * 2;
        }
      }

      if (documento.cliente) {
        ensureSpace(line * 9);
        
        page.drawText(
          documento.tipo === "cotizacion" ? "COTIZACIÓN PARA:" : 
          documento.tipo === "orden_trabajo" ? "TRABAJO PARA:" : // ✅ NUEVO
          "ENVIAR A:", 
          { x: margin, y, size: 11, font: bold, color: rgb(0.3, 0.3, 0.3) }
        );
        y -= line * 1.2;
        
        const clienteInfo = [
          { label: "Nombre:", value: documento.cliente.nombre },
          { label: "Empresa:", value: documento.cliente.empresa },
          { label: "RUT:", value: documento.cliente.rut },
          { label: "Dirección:", value: documento.cliente.direccion },
          { label: "Ciudad:", value: documento.cliente.ciudad },
          { label: "Teléfono:", value: documento.cliente.telefono },
        ];
        
        for (const info of clienteInfo) {
          ensureSpace(line);
          page.drawText(info.label, { x: margin, y, size: small, font: bold });
          page.drawText(info.value || "-", { 
            x: margin + 70, 
            y, 
            size: small, 
            font,
            color: rgb(0.2, 0.2, 0.2)
          });
          y -= line;
        }
        
        y -= line;
      }

      if (documento.comentarios && documento.comentarios.trim() !== "") {
        ensureSpace(line * 4);
        
        page.drawText("COMENTARIOS E INSTRUCCIONES:", {
          x: margin, 
          y, 
          size: 11, 
          font: bold,
          color: rgb(0.3, 0.3, 0.3)
        });
        y -= line * 1.2;
        
        const commentMaxW = width - margin * 2;
        const commentLines = wrapText(documento.comentarios, commentMaxW, small, font);
        
        for (const l of commentLines) {
          ensureSpace(line);
          page.drawText(l, { 
            x: margin, 
            y, 
            size: small, 
            font,
            color: rgb(0.2, 0.2, 0.2)
          });
          y -= line;
        }
        
        y -= line;
      }

      y -= line;
      
      const innerW = width - margin * 2;
      const W = { 
        codigo: 65, 
        cant: 50, 
        desc: 210, 
        pUnit: 80, 
        total: 80 
      };
      
      const X = {
        codigo: margin,
        cant: margin + W.codigo,
        desc: margin + W.codigo + W.cant,
        pUnit: margin + W.codigo + W.cant + W.desc,
        total: margin + W.codigo + W.cant + W.desc + W.pUnit,
        right: margin + innerW,
      };

      const drawTableHeader = () => {
        ensureSpace(line * 3);
        
        page.drawRectangle({
          x: margin,
          y: y - line - 2,
          width: innerW,
          height: line + 8,
          color: rgb(0.95, 0.95, 0.95),
        });
        
        y -= 4;
        
        page.drawText("Código", { x: X.codigo, y, size: 10, font: bold });
        page.drawText("Cant.", { x: X.cant + 5, y, size: 10, font: bold });
        page.drawText("Descripción", { x: X.desc, y, size: 10, font: bold });
        
        const pUnitText = "Precio Unit.";
        const pUnitW = textWidth(pUnitText, 10, bold);
        page.drawText(pUnitText, { 
          x: X.pUnit + W.pUnit - pUnitW - 5, 
          y, 
          size: 10, 
          font: bold 
        });
        
        const totalText = "Total";
        const totalW = textWidth(totalText, 10, bold);
        page.drawText(totalText, { 
          x: X.total + W.total - totalW - 5, 
          y, 
          size: 10, 
          font: bold 
        });
        
        y -= line;
        
        page.drawLine({
          start: { x: margin, y },
          end: { x: margin + innerW, y },
          thickness: 1,
          color: rgb(0.7, 0.7, 0.7),
        });
        
        y -= 8;
      };

      const drawItemRow = (it, index) => {
        const codigo = it.codigo || "-";
        const cantidad = String(Number(it.cantidad || 0));
        const descLines = wrapText(it.descripcion || "-", W.desc - 10, 9, font);
        const precioTxt = fmtMoney(Number(it.precioUnitario || 0));
        const totalTxt = fmtMoney(Number(it.valorTotal || 0));

        const rowHeight = Math.max(descLines.length * line, line * 1.5);
        
        ensureSpace(rowHeight + 12, true);
        
        if (index % 2 === 0) {
          page.drawRectangle({
            x: margin,
            y: y - rowHeight - 4,
            width: innerW,
            height: rowHeight + 8,
            color: rgb(0.98, 0.98, 0.98),
          });
        }
        
        y -= 4;
        
        const rowStartY = y;
        
        page.drawText(codigo, { x: X.codigo, y: rowStartY, size: 9, font });
        
        const cantW = textWidth(cantidad, 9, font);
        page.drawText(cantidad, { 
          x: X.cant + (W.cant / 2) - (cantW / 2), 
          y: rowStartY, 
          size: 9, 
          font 
        });
        
        let yDesc = rowStartY;
        for (const dl of descLines) {
          page.drawText(dl, { x: X.desc, y: yDesc, size: 9, font });
          yDesc -= line;
        }
        
        drawRight(page, precioTxt, X.pUnit + W.pUnit - 5, rowStartY, 9, font);
        drawRight(page, totalTxt, X.total + W.total - 5, rowStartY, 9, bold);

        y -= rowHeight;
        y -= 8;
      };

      drawTableHeader();
      (documento.items || []).forEach((item, idx) => drawItemRow(item, idx));

      ensureSpace(line * 6);

      y -= line * 1.5;

      page.drawLine({
        start: { x: margin, y },
        end: { x: margin + innerW, y },
        thickness: 2,
        color: rgb(1, 0.4, 0),
      });

      y -= line * 2;

      page.drawRectangle({
        x: X.pUnit - 10,
        y: y - line - 4,
        width: W.pUnit + W.total + 15,
        height: line + 12,
        color: rgb(1, 0.95, 0.9),
      });

      y -= 4;

      page.drawText("VALOR TOTAL NETO", { 
        x: X.desc,
        y, 
        size: 12, 
        font: bold,
        color: rgb(0.2, 0.2, 0.2)
      });

      const totalFinal = fmtMoney(documento.totalNeto || 0);
      drawRight(page, totalFinal, X.right - 10, y, 14, bold, rgb(1, 0.4, 0));

      // ✅ NUEVO: Sección personalizable
      y -= line * 3;
      ensureSpace(line * 8);

      const infoBoxY = y;
      const infoBoxHeight = line * 6.5;

      page.drawRectangle({
        x: margin,
        y: y - infoBoxHeight,
        width: innerW,
        height: infoBoxHeight,
        borderColor: rgb(0.7, 0.7, 0.7),
        borderWidth: 1,
      });

      y -= line * 0.8;

      // ✅ Usar campos personalizables
      page.drawText("Incluye:", { x: margin + 10, y, size: 10, font: bold });
      y -= line;
      const incluyeLines = wrapText(documento.incluye || "Precios sin IVA", innerW - 20, 9, font);
      for (const il of incluyeLines) {
        page.drawText(il, { x: margin + 10, y, size: 9, font });
        y -= line;
      }

      y -= line * 0.2;
      const faenaText = `Faena: ${documento.faena || "Interior de planta Generación"}`;
      const faenaLines = wrapText(faenaText, innerW - 20, 9, font);
      for (const fl of faenaLines) {
        page.drawText(fl, { x: margin + 10, y, size: 9, font: bold });
        y -= line;
      }

      y -= line * 0.2;
      const notaText = `Nota: ${documento.nota || "4 días hábiles de trabajo y con bloqueos de seguridad requeridos para la faena"}`;
      const notaLines = wrapText(notaText, innerW - 20, 9, font);
      for (const nl of notaLines) {
        page.drawText(nl, { x: margin + 10, y, size: 9, font });
        y -= line;
      }

      y -= line * 0.5;
      const formaPagoText = `FORMA DE PAGO: ${documento.formaPago || "45 DÍAS HÁBILES CONTRA ORDEN DE COMPRA"}`;
      const formaPagoLines = wrapText(formaPagoText, innerW - 20, 9, font);
      for (const fp of formaPagoLines) {
        page.drawText(fp, { 
          x: margin + 10, 
          y, 
          size: 9, 
          font: bold 
        });
        y -= line;
      }

      y -= line * 2;

      ensureSpace(line * 16);

      const tituloCondiciones = isMyOrganic 
        ? "CONDICIONES COMERCIALES – MYORGANIC"
        : "CONDICIONES COMERCIALES – MEG MONTAJES";

      page.drawText(tituloCondiciones, { 
        x: margin, 
        y, 
        size: 11, 
        font: bold,
        color: rgb(0.2, 0.2, 0.2)
      });

      y -= line * 1.5;

      const condiciones = isMyOrganic 
        ? [
            {
              letra: "A.",
              texto: "El presente plan de servicio considera el despliegue, instalación y monitoreo técnico de los equipos o instrumentos indicados, durante el periodo acordado, con el fin de evaluar su desempeño y cumplimiento operativo."
            },
            {
              letra: "B.",
              texto: "Se incluye el ajuste, recalibración y reacomodo del sistema conforme a los resultados del monitoreo y comportamiento de los componentes, así como la sustitución parcial o total de equipos en caso de desviaciones técnicas."
            },
            {
              letra: "C.",
              texto: "Una vez concluido el periodo de servicio, los equipos podrán ser retirados, mantenidos o mantenerse activos temporalmente sin costo adicional, según las condiciones y aprobación del cliente."
            },
          ]
        : [
            {
              letra: "A.",
              texto: "El presente plan de servicio considera el despliegue, instalación y montaje industrial de los equipos y sistemas indicados, por el periodo acordado con el cliente, pudiendo extenderse según el avance o requerimientos del proyecto."
            },
            {
              letra: "B.",
              texto: "Incluye el ajuste, alineación y reacomodo de estructuras o elementos de soportación, así como el reemplazo parcial o total de componentes durante el periodo de servicio, con el fin de asegurar la seguridad, estabilidad y eficiencia operativa del sistema instalado."
            },
            {
              letra: "C.",
              texto: "Finalizado el servicio, los equipos o sistemas desplegados podrán ser retirados, mantenidos o permanecer en operación sin costo adicional, según las condiciones definidas y aprobadas con el cliente."
            },
          ];

      for (const cond of condiciones) {
        ensureSpace(line * 5);
        
        page.drawText(cond.letra, { 
          x: margin, 
          y, 
          size: 10, 
          font: bold,
          color: rgb(0.3, 0.3, 0.3)
        });
        
        const textoLines = wrapText(cond.texto, innerW - 30, 9, font);
        for (const tl of textoLines) {
          page.drawText(tl, { 
            x: margin + 20, 
            y, 
            size: 9, 
            font,
            color: rgb(0.2, 0.2, 0.2)
          });
          y -= line;
        }
        
        y -= line * 0.5;
      }

      y -= line * 2;

      y -= line * 3;
      
      if (y < margin + 30) {
        page = pageAdd();
        ({ width, height } = page.getSize());
        y = height - margin;
      }
      
      const footerY = margin - 10;
      page.drawLine({
        start: { x: margin, y: footerY + 20 },
        end: { x: width - margin, y: footerY + 20 },
        thickness: 0.5,
        color: rgb(0.8, 0.8, 0.8),
      });
      
      const footerText = `Documento generado el ${new Date().toLocaleDateString('es-CL')} | ${isMyOrganic ? "MyOrganic" : "MEG Industrial"}`;
      const footerW = textWidth(footerText, 8, font);
      page.drawText(footerText, {
        x: (width - footerW) / 2,
        y: footerY + 8,
        size: 8,
        font,
        color: rgb(0.6, 0.6, 0.6),
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const nombre = `${labelTipo.toLowerCase().replace(/ /g, '-')}-${documento.numero || Date.now()}.pdf`;
      saveAs(blob, nombre);
      
    } catch (err) {
      console.error("Error al generar PDF:", err);
      alert(`Error al generar el PDF: ${err.message}`);
    }
  };

  /* ===== Funciones de filtrado ===== */
  const filtrarDocumentos = (documentos, filtros) => {
    return documentos.filter(doc => {
      const clienteNombre = doc.cliente?.nombre?.toLowerCase() || "";
      const clienteEmpresa = doc.cliente?.empresa?.toLowerCase() || "";
      const clienteRUT = doc.cliente?.rut?.toLowerCase() || "";
      const docFecha = doc.fecha || "";

      if (filtros.cliente) {
        const buscar = filtros.cliente.toLowerCase();
        if (!clienteNombre.includes(buscar) && !clienteEmpresa.includes(buscar)) {
          return false;
        }
      }

      if (filtros.rut) {
        if (!clienteRUT.includes(filtros.rut.toLowerCase())) {
          return false;
        }
      }

      if (filtros.desde && docFecha < filtros.desde) {
        return false;
      }

      if (filtros.hasta && docFecha > filtros.hasta) {
        return false;
      }

      return true;
    });
  };

  const ordenarPorFecha = (documentos) => {
    return [...documentos].sort((a, b) => {
      const fechaA = a.fecha || "";
      const fechaB = b.fecha || "";
      
      const comparacionFecha = fechaB.localeCompare(fechaA);
      
      if (comparacionFecha === 0) {
        const numeroA = a.numero || "";
        const numeroB = b.numero || "";
        return numeroB.localeCompare(numeroA);
      }
      
      return comparacionFecha;
    });
  };

  const paginarDocumentos = (documentos, pagina, itemsPorPagina = ITEMS_POR_PAGINA) => {
    const inicio = (pagina - 1) * itemsPorPagina;
    const fin = inicio + itemsPorPagina;
    const paginados = documentos.slice(inicio, fin);
    const totalPaginas = Math.ceil(documentos.length / itemsPorPagina);
    
    return { paginados, totalPaginas, total: documentos.length };
  };

  const brandConfig = getBrandConfig(user);

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900">
      <header 
        className="sticky top-0 z-20 text-white shadow-md"
        style={{ 
          background: `linear-gradient(135deg, ${brandConfig.primaryColor} 0%, ${brandConfig.accentColor} 100%)`
        }}
      >
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <img 
                src={brandConfig.logo} 
                alt={brandConfig.name}
                className="h-10 w-auto object-contain bg-white rounded-lg px-2 py-1"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
              <div>
                <h1 className="text-2xl font-bold tracking-tight">{brandConfig.name}</h1>
                <p className="text-sm text-white/80">Sistema de Gestión</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.location.assign('/')}
                className="bg-white/10 hover:bg-white/20 text-white border-white/20"
              >
                ← Volver al Principal
              </Button>
              <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur text-sm font-medium">
                {user || 'Usuario'}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  localStorage.removeItem('app-user');
                  window.location.assign('/');
                }}
                className="text-white hover:bg-white/10"
              >
                Cerrar sesión
              </Button>
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v)}>
            <TabsList className="flex w-full md:w-auto gap-2 bg-white/10 backdrop-blur p-1 rounded-full border border-white/20">
              <TabsTrigger 
                value="clientes" 
                className="rounded-full px-4 py-2 text-sm text-white/80 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow"
              >
                Proveedores
              </TabsTrigger>
              <TabsTrigger 
                value="cotizaciones" 
                className="rounded-full px-4 py-2 text-sm text-white/80 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow"
              >
                Cotizaciones
              </TabsTrigger>
              <TabsTrigger 
                value="ordenes-compra" 
                className="rounded-full px-4 py-2 text-sm text-white/80 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow"
              >
                Órdenes de Compra
              </TabsTrigger>
              {/* ✅ NUEVO TAB */}
              <TabsTrigger 
                value="ordenes-trabajo" 
                className="rounded-full px-4 py-2 text-sm text-white/80 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow"
              >
                Órdenes de Trabajo
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v)}>
          {/* ===== CLIENTES/PROVEEDORES ===== */}
          <TabsContent value="clientes">
            <div className="grid lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-1 shadow-sm border border-slate-200 bg-white">
                <CardContent className="p-6">
                  <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                    <div 
                      className="w-1 h-6 rounded-full" 
                      style={{ backgroundColor: brandConfig.primaryColor }}
                    />
                    {/* ✅ CAMBIO: Cliente → Proveedor */}
                    Registrar Nuevo Proveedor
                  </h2>
                  <div className="grid grid-cols-1 gap-4 mb-4">
                    <div><Label>Nombre</Label><Input value={nuevoCliente.nombre} onChange={(e) => setNuevoCliente({...nuevoCliente, nombre: e.target.value})} /></div>
                    <div><Label>Empresa</Label><Input value={nuevoCliente.empresa} onChange={(e) => setNuevoCliente({...nuevoCliente, empresa: e.target.value})} /></div>
                    <div><Label>RUT</Label><Input value={nuevoCliente.rut} onChange={(e) => setNuevoCliente({...nuevoCliente, rut: e.target.value})} /></div>
                    <div><Label>Dirección</Label><Input value={nuevoCliente.direccion} onChange={(e) => setNuevoCliente({...nuevoCliente, direccion: e.target.value})} /></div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Ciudad</Label><Input value={nuevoCliente.ciudad} onChange={(e) => setNuevoCliente({...nuevoCliente, ciudad: e.target.value})} /></div>
                      <div><Label>Teléfono</Label><Input value={nuevoCliente.telefono} onChange={(e) => setNuevoCliente({...nuevoCliente, telefono: e.target.value})} /></div>
                    </div>
                    <div><Label>Correo (opcional)</Label><Input value={nuevoCliente.correo} onChange={(e) => setNuevoCliente({...nuevoCliente, correo: e.target.value})} /></div>
                  </div>
                  <div className="flex justify-end">
                    <Button 
                      type="button" 
                      onClick={agregarCliente}
                      style={{ backgroundColor: brandConfig.primaryColor }}
                      className="text-white hover:opacity-90"
                    >
                      Agregar Proveedor
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 shadow-sm border border-slate-200 bg-white">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-semibold flex items-center gap-2">
                      <div 
                        className="w-1 h-6 rounded-full" 
                        style={{ backgroundColor: brandConfig.primaryColor }}
                      />
                      Lista de Proveedores
                    </h2>
                    {loading && <span className="text-xs px-2 py-1 rounded bg-slate-100 border">Cargando…</span>}
                  </div>
                  <div className="overflow-x-auto">
                    <Table className="min-w-[720px]">
                      <TableHeader className="sticky top-0 bg-slate-50">
                        <TableRow>
                          <TableHead>Nombre</TableHead>
                          <TableHead>Empresa</TableHead>
                          <TableHead>RUT</TableHead>
                          <TableHead>Dirección</TableHead>
                          <TableHead>Ciudad</TableHead>
                          <TableHead>Teléfono</TableHead>
                          <TableHead>Correo</TableHead>
                          <TableHead>Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {clientes.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} className="text-center text-slate-500 py-8">Sin proveedores registrados</TableCell>
                          </TableRow>
                        ) : clientes.map(cliente => (
                          <TableRow key={cliente.id} className="hover:bg-slate-50">
                            <TableCell className="font-medium">{cliente.nombre}</TableCell>
                            <TableCell>{cliente.empresa}</TableCell>
                            <TableCell>{cliente.rut}</TableCell>
                            <TableCell>{cliente.direccion}</TableCell>
                            <TableCell>{cliente.ciudad}</TableCell>
                            <TableCell>{cliente.telefono}</TableCell>
                            <TableCell className="truncate max-w-[180px]">{cliente.correo}</TableCell>
                            <TableCell className="text-right">
                              <Button type="button" variant="ghost" size="sm" onClick={() => eliminarCliente(cliente.id)}>
                                <Trash2 size={16} className="text-red-500" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ===== COTIZACIONES ===== */}
          <TabsContent value="cotizaciones">
            <div className="flex justify-between mb-6">
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <div 
                  className="w-1.5 h-8 rounded-full" 
                  style={{ backgroundColor: brandConfig.primaryColor }}
                />
                Cotizaciones
              </h2>
              <Button 
                type="button" 
                onClick={() => crearDocumento("cotizacion")}
                style={{ backgroundColor: brandConfig.primaryColor }}
                className="text-white hover:opacity-90"
              >
                + Nueva Cotización
              </Button>
            </div>

            <Card className="mb-6 shadow-sm border border-slate-200 bg-white">
              <CardContent className="p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <div 
                    className="w-1 h-5 rounded-full" 
                    style={{ backgroundColor: brandConfig.primaryColor }}
                  />
                  Filtros
                </h3>
                <div className="grid md:grid-cols-4 gap-4">
                  <div>
                    <Label>Proveedor/Empresa</Label>
                    <Input
                      placeholder="Buscar..."
                      value={filtrosCot.cliente}
                      onChange={(e) => setFiltrosCot({ ...filtrosCot, cliente: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>RUT</Label>
                    <Input
                      placeholder="12.345.678-9"
                      value={filtrosCot.rut}
                      onChange={(e) => setFiltrosCot({ ...filtrosCot, rut: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Desde</Label>
                    <Input
                      type="date"
                      value={filtrosCot.desde}
                      onChange={(e) => setFiltrosCot({ ...filtrosCot, desde: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Hasta</Label>
                    <Input
                      type="date"
                      value={filtrosCot.hasta}
                      onChange={(e) => setFiltrosCot({ ...filtrosCot, hasta: e.target.value })}
                    />
                  </div>
                </div>
                {(filtrosCot.cliente || filtrosCot.rut || filtrosCot.desde || filtrosCot.hasta) && (
                  <div className="mt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFiltrosCot({ cliente: "", rut: "", desde: "", hasta: "" })}
                    >
                      Limpiar filtros
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {(() => {
              const filtradas = filtrarDocumentos(cotizaciones, filtrosCot);
              const ordenadas = ordenarPorFecha(filtradas);
              const { paginados, totalPaginas, total } = paginarDocumentos(ordenadas, paginaCot);

              if (ordenadas.length === 0) {
                return (
                  <Card className="shadow-sm border border-slate-200 bg-white">
                    <CardContent className="p-12 text-center">
                      <p className="text-slate-500 text-lg">No hay cotizaciones que coincidan con los filtros</p>
                    </CardContent>
                  </Card>
                );
              }

              return (
                <>
                  <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {paginados.map(cot => (
                      <Card key={cot.id} className="shadow-sm border border-slate-200 bg-white hover:shadow-md transition-all hover:border-slate-300">
                        <CardContent className="p-5">
                          <div className="flex justify-between items-start gap-4 mb-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <div 
                                  className="w-1 h-5 rounded-full" 
                                  style={{ backgroundColor: brandConfig.primaryColor }}
                                />
                                <h3 className="font-semibold text-lg">
                                  {cot.numero || `Cotización #${cot.id.slice(0, 4)}`}
                                </h3>
                              </div>
                              <p className="text-sm text-slate-500">📅 {cot.fecha}</p>
                            </div>
                          </div>
                          <div className="text-sm space-y-2 mb-4 p-3 bg-slate-50 rounded-lg">
                            <p><span className="font-medium text-slate-600">Proveedor:</span> {cot.cliente?.nombre || "—"}</p>
                            <p><span className="font-medium text-slate-600">Empresa:</span> {cot.cliente?.empresa || "—"}</p>
                            <p className="text-base font-bold" style={{ color: brandConfig.primaryColor }}>
                              Total: {fmtMoney(cot.totalNeto)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Button 
                              type="button" 
                              variant="secondary" 
                              size="sm" 
                              onClick={() => setEditRef({ id: cot.id, tipo: "cotizacion" })}
                              className="flex-1"
                            >
                              ✏️ Editar
                            </Button>
                            <Button 
                              type="button" 
                              variant="outline" 
                              size="sm" 
                              onClick={() => exportarPDF(cot)}
                              className="flex-1"
                              style={{ 
                                borderColor: brandConfig.primaryColor,
                                color: brandConfig.primaryColor 
                              }}
                            >
                              📄 PDF
                            </Button>
                            <Button 
                              type="button" 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => eliminarDocumento(cot.id, "cotizacion")}
                              className="text-red-500 hover:bg-red-50"
                            >
                              <Trash2 size={16} />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>

                  {totalPaginas > 1 && (
                    <Card className="mt-6 shadow-sm border border-slate-200 bg-white">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <p className="text-sm text-slate-600">
                            Mostrando {((paginaCot - 1) * ITEMS_POR_PAGINA) + 1} - {Math.min(paginaCot * ITEMS_POR_PAGINA, total)} de {total} cotizaciones
                          </p>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPaginaCot(p => Math.max(1, p - 1))}
                              disabled={paginaCot === 1}
                            >
                              ← Anterior
                            </Button>
                            
                            <div className="flex gap-1">
                              {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(num => (
                                <Button
                                  key={num}
                                  type="button"
                                  variant={paginaCot === num ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => setPaginaCot(num)}
                                  style={paginaCot === num ? { backgroundColor: brandConfig.primaryColor } : {}}
                                  className={paginaCot === num ? "text-white" : ""}
                                >
                                  {num}
                                </Button>
                              ))}
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPaginaCot(p => Math.min(totalPaginas, p + 1))}
                              disabled={paginaCot === totalPaginas}
                            >
                              Siguiente →
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </>
              );
            })()}
          </TabsContent>

          {/* ===== ÓRDENES DE COMPRA ===== */}
          <TabsContent value="ordenes-compra">
            <div className="flex justify-between mb-6">
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <div 
                  className="w-1.5 h-8 rounded-full" 
                  style={{ backgroundColor: brandConfig.primaryColor }}
                />
                Órdenes de Compra
              </h2>
              <Button 
                type="button" 
                onClick={() => crearDocumento("orden_compra")}
                style={{ backgroundColor: brandConfig.primaryColor }}
                className="text-white hover:opacity-90"
              >
                + Nueva Orden de Compra
              </Button>
            </div>

            <Card className="mb-6 shadow-sm border border-slate-200 bg-white">
              <CardContent className="p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <div 
                    className="w-1 h-5 rounded-full" 
                    style={{ backgroundColor: brandConfig.primaryColor }}
                  />
                  Filtros
                </h3>
                <div className="grid md:grid-cols-4 gap-4">
                  <div>
                    <Label>Proveedor/Empresa</Label>
                    <Input
                      placeholder="Buscar..."
                      value={filtrosOC.cliente}
                      onChange={(e) => setFiltrosOC({ ...filtrosOC, cliente: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>RUT</Label>
                    <Input
                      placeholder="12.345.678-9"
                      value={filtrosOC.rut}
                      onChange={(e) => setFiltrosOC({ ...filtrosOC, rut: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Desde</Label>
                    <Input
                      type="date"
                      value={filtrosOC.desde}
                      onChange={(e) => setFiltrosOC({ ...filtrosOC, desde: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Hasta</Label>
                    <Input
                      type="date"
                      value={filtrosOC.hasta}
                      onChange={(e) => setFiltrosOC({ ...filtrosOC, hasta: e.target.value })}
                    />
                  </div>
                </div>
                {(filtrosOC.cliente || filtrosOC.rut || filtrosOC.desde || filtrosOC.hasta) && (
                  <div className="mt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFiltrosOC({ cliente: "", rut: "", desde: "", hasta: "" })}
                    >
                      Limpiar filtros
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {(() => {
              const filtradas = filtrarDocumentos(ordenesCompra, filtrosOC);
              const ordenadas = ordenarPorFecha(filtradas);
              const { paginados, totalPaginas, total } = paginarDocumentos(ordenadas, paginaOC);

              if (ordenadas.length === 0) {
                return (
                  <Card className="shadow-sm border border-slate-200 bg-white">
                    <CardContent className="p-12 text-center">
                      <p className="text-slate-500 text-lg">No hay órdenes de compra que coincidan con los filtros</p>
                    </CardContent>
                  </Card>
                );
              }

              return (
                <>
                  <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {paginados.map(oc => (
                      <Card key={oc.id} className="shadow-sm border border-slate-200 bg-white hover:shadow-md transition-all hover:border-slate-300">
                        <CardContent className="p-5">
                          <div className="flex justify-between items-start gap-4 mb-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <div 
                                  className="w-1 h-5 rounded-full" 
                                  style={{ backgroundColor: brandConfig.primaryColor }}
                                />
                                <h3 className="font-semibold text-lg">
                                  {oc.numero || `Orden de Compra #${oc.id.slice(0, 4)}`}
                                </h3>
                              </div>
                              <p className="text-sm text-slate-500">📅 {oc.fecha}</p>
                            </div>
                          </div>
                          <div className="text-sm space-y-2 mb-4 p-3 bg-slate-50 rounded-lg">
                            <p><span className="font-medium text-slate-600">Proveedor:</span> {oc.cliente?.nombre || "—"}</p>
                            <p><span className="font-medium text-slate-600">Empresa:</span> {oc.cliente?.empresa || "—"}</p>
                            <p className="text-base font-bold" style={{ color: brandConfig.primaryColor }}>
                              Total: {fmtMoney(oc.totalNeto)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Button 
                              type="button" 
                              variant="secondary" 
                              size="sm" 
                              onClick={() => setEditRef({ id: oc.id, tipo: "orden_compra" })}
                              className="flex-1"
                            >
                              ✏️ Editar
                            </Button>
                            <Button 
                              type="button" 
                              variant="outline" 
                              size="sm" 
                              onClick={() => exportarPDF(oc)}
                              className="flex-1"
                              style={{ 
                                borderColor: brandConfig.primaryColor,
                                color: brandConfig.primaryColor 
                              }}
                            >
                              📄 PDF
                            </Button>
                            <Button 
                              type="button" 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => eliminarDocumento(oc.id, "orden_compra")}
                              className="text-red-500 hover:bg-red-50"
                            >
                              <Trash2 size={16} />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>

                  {totalPaginas > 1 && (
                    <Card className="mt-6 shadow-sm border border-slate-200 bg-white">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <p className="text-sm text-slate-600">
                            Mostrando {((paginaOC - 1) * ITEMS_POR_PAGINA) + 1} - {Math.min(paginaOC * ITEMS_POR_PAGINA, total)} de {total} órdenes
                          </p>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPaginaOC(p => Math.max(1, p - 1))}
                              disabled={paginaOC === 1}
                            >
                              ← Anterior
                            </Button>
                            
                            <div className="flex gap-1">
                              {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(num => (
                                <Button
                                  key={num}
                                  type="button"
                                  variant={paginaOC === num ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => setPaginaOC(num)}
                                  style={paginaOC === num ? { backgroundColor: brandConfig.primaryColor } : {}}
                                  className={paginaOC === num ? "text-white" : ""}
                                >
                                  {num}
                                </Button>
                              ))}
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPaginaOC(p => Math.min(totalPaginas, p + 1))}
                              disabled={paginaOC === totalPaginas}
                            >
                              Siguiente →
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </>
              );
            })()}
          </TabsContent>

          {/* ✅ NUEVO: ÓRDENES DE TRABAJO */}
          <TabsContent value="ordenes-trabajo">
            <div className="flex justify-between mb-6">
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <div 
                  className="w-1.5 h-8 rounded-full" 
                  style={{ backgroundColor: brandConfig.primaryColor }}
                />
                Órdenes de Trabajo
              </h2>
              <Button 
                type="button" 
                onClick={() => crearDocumento("orden_trabajo")}
                style={{ backgroundColor: brandConfig.primaryColor }}
                className="text-white hover:opacity-90"
              >
                + Nueva Orden de Trabajo
              </Button>
            </div>

            <Card className="mb-6 shadow-sm border border-slate-200 bg-white">
              <CardContent className="p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <div 
                    className="w-1 h-5 rounded-full" 
                    style={{ backgroundColor: brandConfig.primaryColor }}
                  />
                  Filtros
                </h3>
                <div className="grid md:grid-cols-4 gap-4">
                  <div>
                    <Label>Proveedor/Empresa</Label>
                    <Input
                      placeholder="Buscar..."
                      value={filtrosOT.cliente}
                      onChange={(e) => setFiltrosOT({ ...filtrosOT, cliente: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>RUT</Label>
                    <Input
                      placeholder="12.345.678-9"
                      value={filtrosOT.rut}
                      onChange={(e) => setFiltrosOT({ ...filtrosOT, rut: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Desde</Label>
                    <Input
                      type="date"
                      value={filtrosOT.desde}
                      onChange={(e) => setFiltrosOT({ ...filtrosOT, desde: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Hasta</Label>
                    <Input
                      type="date"
                      value={filtrosOT.hasta}
                      onChange={(e) => setFiltrosOT({ ...filtrosOT, hasta: e.target.value })}
                    />
                  </div>
                </div>
                {(filtrosOT.cliente || filtrosOT.rut || filtrosOT.desde || filtrosOT.hasta) && (
                  <div className="mt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFiltrosOT({ cliente: "", rut: "", desde: "", hasta: "" })}
                    >
                      Limpiar filtros
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {(() => {
              const filtradas = filtrarDocumentos(ordenesTrabajo, filtrosOT);
              const ordenadas = ordenarPorFecha(filtradas);
              const { paginados, totalPaginas, total } = paginarDocumentos(ordenadas, paginaOT);

              if (ordenadas.length === 0) {
                return (
                  <Card className="shadow-sm border border-slate-200 bg-white">
                    <CardContent className="p-12 text-center">
                      <p className="text-slate-500 text-lg">No hay órdenes de trabajo que coincidan con los filtros</p>
                    </CardContent>
                  </Card>
                );
              }

              return (
                <>
                  <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {paginados.map(ot => {
                      const cotRelacionada = ot.cotizacionId ? cotizaciones.find(c => c.id === ot.cotizacionId) : null;
                      
                      return (
                        <Card key={ot.id} className="shadow-sm border border-slate-200 bg-white hover:shadow-md transition-all hover:border-slate-300">
                          <CardContent className="p-5">
                            <div className="flex justify-between items-start gap-4 mb-3">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <div 
                                    className="w-1 h-5 rounded-full" 
                                    style={{ backgroundColor: brandConfig.primaryColor }}
                                  />
                                  <h3 className="font-semibold text-lg">
                                    {ot.numero || `Orden de Trabajo #${ot.id.slice(0, 4)}`}
                                  </h3>
                                </div>
                                <p className="text-sm text-slate-500">📅 {ot.fecha}</p>
                                {cotRelacionada && (
                                  <p className="text-xs text-slate-400 mt-1">
                                    📋 Basada en: {cotRelacionada.numero}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="text-sm space-y-2 mb-4 p-3 bg-slate-50 rounded-lg">
                              <p><span className="font-medium text-slate-600">Proveedor:</span> {ot.cliente?.nombre || "—"}</p>
                              <p><span className="font-medium text-slate-600">Empresa:</span> {ot.cliente?.empresa || "—"}</p>
                              <p className="text-base font-bold" style={{ color: brandConfig.primaryColor }}>
                                Total: {fmtMoney(ot.totalNeto)}
                              </p>
                            </div>
                            <div className="flex gap-2">
                              <Button 
                                type="button" 
                                variant="secondary" 
                                size="sm" 
                                onClick={() => setEditRef({ id: ot.id, tipo: "orden_trabajo" })}
                                className="flex-1"
                              >
                                ✏️ Editar
                              </Button>
                              <Button 
                                type="button" 
                                variant="outline" 
                                size="sm" 
                                onClick={() => exportarPDF(ot)}
                                className="flex-1"
                                style={{ 
                                  borderColor: brandConfig.primaryColor,
                                  color: brandConfig.primaryColor 
                                }}
                              >
                                📄 PDF
                              </Button>
                              <Button 
                                type="button" 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => eliminarDocumento(ot.id, "orden_trabajo")}
                                className="text-red-500 hover:bg-red-50"
                              >
                                <Trash2 size={16} />
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>

                  {totalPaginas > 1 && (
                    <Card className="mt-6 shadow-sm border border-slate-200 bg-white">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <p className="text-sm text-slate-600">
                            Mostrando {((paginaOT - 1) * ITEMS_POR_PAGINA) + 1} - {Math.min(paginaOT * ITEMS_POR_PAGINA, total)} de {total} órdenes de trabajo
                          </p>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPaginaOT(p => Math.max(1, p - 1))}
                              disabled={paginaOT === 1}
                            >
                              ← Anterior
                            </Button>
                            
                            <div className="flex gap-1">
                              {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(num => (
                                <Button
                                  key={num}
                                  type="button"
                                  variant={paginaOT === num ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => setPaginaOT(num)}
                                  style={paginaOT === num ? { backgroundColor: brandConfig.primaryColor } : {}}
                                  className={paginaOT === num ? "text-white" : ""}
                                >
                                  {num}
                                </Button>
                              ))}
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPaginaOT(p => Math.min(totalPaginas, p + 1))}
                              disabled={paginaOT === totalPaginas}
                            >
                              Siguiente →
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </>
              );
            })()}
          </TabsContent>
        </Tabs>
      </main>

      {/* Modal Editor */}
      {documentoActual && editRef && (
        <DocumentoEditor
          documento={documentoActual}
          clientes={clientes}
          cotizaciones={cotizaciones}
          onSave={guardarDocumentoDesdeEditor}
          onClose={() => setEditRef(null)}
          brandConfig={brandConfig}
        />
      )}
    </div>
  );
}

/* ===========================
   Componente: DocumentoEditor
   =========================== */
function DocumentoEditor({ documento, clientes, cotizaciones, onSave, onClose, brandConfig }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(documento)));

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(documento)));
  }, [documento]);

  const recomputeTotals = (items) => items.reduce((s, it) => s + (Number(it.valorTotal) || 0), 0);

  const setClientePorId = (id) => {
    const cli = clientes.find(c => c.id === id) || null;
    setDraft(d => ({ ...d, cliente: cli }));
  };

  const setComentario = (txt) => setDraft(d => ({ ...d, comentarios: txt }));

  // ✅ NUEVO: Setters para campos personalizables
  const setIncluye = (txt) => setDraft(d => ({ ...d, incluye: txt }));
  const setFaena = (txt) => setDraft(d => ({ ...d, faena: txt }));
  const setNota = (txt) => setDraft(d => ({ ...d, nota: txt }));
  const setFormaPago = (txt) => setDraft(d => ({ ...d, formaPago: txt }));

  // ✅ NUEVO: Setter para cotización relacionada (solo OT)
  const setCotizacionId = (id) => setDraft(d => ({ ...d, cotizacionId: id || null }));

  const addItem = () => {
    setDraft(d => {
      const nuevo = { id: uid(), codigo: "", cantidad: 1, descripcion: "", precioUnitario: 0, valorTotal: 0 };
      const items = [...d.items, nuevo];
      return { ...d, items, totalNeto: recomputeTotals(items) };
    });
  };

  const delItem = (itemId) => {
    setDraft(d => {
      const items = d.items.filter(i => i.id !== itemId);
      return { ...d, items, totalNeto: recomputeTotals(items) };
    });
  };

  const updItem = (itemId, campo, valor) => {
    setDraft(d => {
      const items = d.items.map(it => {
        if (it.id !== itemId) return it;
        const next = { ...it, [campo]: ['cantidad','precioUnitario'].includes(campo) ? Number(valor || 0) : valor };
        const cantidad = Number(next.cantidad || 0);
        const precio   = Number(next.precioUnitario || 0);
        next.valorTotal = cantidad * precio;
        return next;
      });
      return { ...d, items, totalNeto: recomputeTotals(items) };
    });
  };

  const handleGuardar = () => {
    onSave(draft);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-none max-w-none w-[98vw] lg:w-[1250px] h-[85vh] overflow-y-auto p-0">
        <DialogHeader className="sticky top-0 bg-white/80 backdrop-blur z-10 border-b p-6">
          <DialogTitle className="text-xl">
            {draft.tipo === "cotizacion" ? "Editar Cotización" : 
             draft.tipo === "orden_compra" ? "Editar Orden de Compra" :
             "Editar Orden de Trabajo"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 p-6">
          <div>
            <Label className="block mb-2">Número / Nombre del Documento</Label>
            <Input
              value={draft.numero || ""}
              onChange={(e) => setDraft(d => ({ ...d, numero: e.target.value }))}
              placeholder={
                draft.tipo === "cotizacion" ? "Ej: COT-2025-001" : 
                draft.tipo === "orden_compra" ? "Ej: OC-2025-001" :
                "Ej: OT-2025-001"
              }
            />
          </div>

          {/* ✅ NUEVO: Si es OT, mostrar selector de cotización */}
          {draft.tipo === "orden_trabajo" && (
            <div>
              <Label className="block mb-2">Basado en Cotización (opcional)</Label>
              <select
                value={draft.cotizacionId || ""}
                onChange={(e) => setCotizacionId(e.target.value)}
                className="w-full p-2 border rounded bg-white"
              >
                <option value="">-- Sin cotización relacionada --</option>
                {cotizaciones.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.numero || `COT-${c.id.slice(0, 6)}`} - {c.cliente?.nombre || "Sin cliente"}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 mt-1">
                Selecciona la cotización en la que se basa esta orden de trabajo (opcional)
              </p>
            </div>
          )}
            
          <div>
            <Label className="block mb-2">Seleccionar Proveedor</Label>
            <select
              value={draft.cliente?.id || ""}
              onChange={(e) => setClientePorId(e.target.value)}
              className="w-full p-2 border rounded bg-white"
            >
              <option value="">-- Seleccionar --</option>
              {clientes.map(c => (
                <option key={c.id} value={c.id}>{c.nombre} - {c.empresa}</option>
              ))}
            </select>
          </div>

          {draft.cliente && (
            <div className="grid md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded border">  
              <div><strong>Nombre:</strong> {draft.cliente.nombre}</div>
              <div><strong>Empresa:</strong> {draft.cliente.empresa}</div>
              <div><strong>RUT:</strong> {draft.cliente.rut}</div>
              <div><strong>Dirección:</strong> {draft.cliente.direccion}</div>
              <div><strong>Ciudad:</strong> {draft.cliente.ciudad}</div>
              <div><strong>Teléfono:</strong> {draft.cliente.telefono}</div>
            </div>
          )}

          <div>
            <Label>Comentarios o instrucciones especiales</Label>
            <Textarea
              value={draft.comentarios}
              onChange={(e) => setComentario(e.target.value)}
              className="w-full min-h-[100px]"
              placeholder="Escribe aquí…"
            />
          </div>

          {/* ✅ NUEVO: Campos personalizables */}
          <Card className="bg-blue-50 border-blue-200">
            <CardContent className="p-4 space-y-4">
              <h3 className="font-semibold text-blue-900 mb-2">Información del Documento (aparecerá en el PDF)</h3>
              
              <div>
                <Label>Incluye</Label>
                <Input
                  value={draft.incluye || ""}
                  onChange={(e) => setIncluye(e.target.value)}
                  placeholder="Ej: Precios sin IVA"
                />
              </div>

              <div>
                <Label>Faena</Label>
                <Input
                  value={draft.faena || ""}
                  onChange={(e) => setFaena(e.target.value)}
                  placeholder="Ej: Interior de planta Generación"
                />
              </div>

              <div>
                <Label>Nota</Label>
                <Textarea
                  value={draft.nota || ""}
                  onChange={(e) => setNota(e.target.value)}
                  placeholder="Ej: 4 días hábiles de trabajo y con bloqueos de seguridad requeridos para la faena"
                  className="min-h-[60px]"
                />
              </div>

              <div>
                <Label>Forma de Pago</Label>
                <Input
                  value={draft.formaPago || ""}
                  onChange={(e) => setFormaPago(e.target.value)}
                  placeholder="Ej: 45 DÍAS HÁBILES CONTRA ORDEN DE COMPRA"
                />
              </div>
            </CardContent>
          </Card>

          <div>
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold">Ítems</h3>
              <Button type="button" onClick={addItem}>+ Agregar Ítem</Button>
            </div>

            <div className="overflow-auto rounded border bg-white max-h-[62vh]">
              <Table className="min-w-[1400px]">
                <TableHeader className="sticky top-0 bg-white">
                  <TableRow>
                    <TableHead className="w-48">Código</TableHead>
                    <TableHead className="w-28">Cantidad</TableHead>
                    <TableHead className="w-[48rem]">Descripción</TableHead>
                    <TableHead className="w-48">Precio Unitario Neto</TableHead>
                    <TableHead className="w-48">Valor Total Neto</TableHead>
                    <TableHead className="w-24 text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {draft.items.map(item => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Input
                          value={item.codigo}
                          onChange={(e) => updItem(item.id, 'codigo', e.target.value)}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          inputMode="numeric"
                          value={item.cantidad}
                          onChange={(e) => updItem(item.id, 'cantidad', e.target.value)}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={item.descripcion}
                          onChange={(e) => updItem(item.id, 'descripcion', e.target.value)}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          inputMode="numeric"
                          value={item.precioUnitario}
                          onChange={(e) => updItem(item.id, 'precioUnitario', e.target.value)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-medium">
                        {fmtMoney(item.valorTotal || 0)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button type="button" variant="ghost" size="sm" onClick={() => delItem(item.id)}>
                          <Trash2 size={16} />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end">
            <div className="text-right">
              <div className="text-sm text-slate-500">Valor Total Neto</div>
              <div className="text-2xl font-bold">{fmtMoney(draft.totalNeto || 0)}</div>
            </div>
          </div>

          <div className="sticky bottom-0 bg-white/80 backdrop-blur pt-2 border-t flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button 
              type="button" 
              onClick={handleGuardar}
              style={{ backgroundColor: brandConfig.primaryColor }}
              className="text-white hover:opacity-90"
            >
              💾 Guardar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
