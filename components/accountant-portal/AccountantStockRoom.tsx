"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export type AccountantLang = "en" | "fr" | "rw";

export interface AccountingRulesConfig {
  currencyLabel?: string;
  defaultTermFee?: number;
  termsList?: string[];
  [key: string]: unknown;
}

interface AccountantStockRoomProps {
  tenantKey: string;
  rules?: AccountingRulesConfig;
  lang?: AccountantLang;
  onNotify: (msg: string, isError?: boolean) => void;
  academicYear?: string;
  term?: string;
  accountantName?: string;
  accountantEmail?: string;
}

type StockCategory =
  | "Uniforms"
  | "Books & Stationery"
  | "Lab & ICT"
  | "Kitchen & Food"
  | "Cleaning & Hygiene"
  | "Other";

type MovementType = "in" | "out" | "adjust";

interface StockItem {
  id: string;
  name: string;
  sku: string;
  category: StockCategory;
  unit: string;
  quantity: number;
  reorderLevel: number;
  unitCost: number;
  location: string;
  updatedAt: string;
}

interface StockMovement {
  id: string;
  itemId: string;
  itemName: string;
  type: MovementType;
  quantity: number;
  unitCost: number;
  recipient: string;
  classStream: string;
  note: string;
  recordedBy: string;
  term: string;
  academicYear: string;
  createdAt: string;
}

const CATEGORIES: StockCategory[] = [
  "Uniforms",
  "Books & Stationery",
  "Lab & ICT",
  "Kitchen & Food",
  "Cleaning & Hygiene",
  "Other",
];

function toIso(raw: unknown): string {
  if (!raw) return new Date().toISOString();
  if (
    typeof raw === "object" &&
    raw !== null &&
    "toDate" in raw &&
    typeof (raw as { toDate: () => Date }).toDate === "function"
  ) {
    const d = (raw as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  const d = new Date(String(raw));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export default function AccountantStockRoom({
  tenantKey,
  rules,
  lang = "en",
  onNotify,
  academicYear = "2026-2027",
  term = "Term 2",
  accountantName = "Accountant",
  accountantEmail = "",
}: AccountantStockRoomProps) {
  const isFr = lang === "fr";
  const currencyLabel = rules?.currencyLabel || "RWF";

  const tText = useCallback(
    (en: string, fr: string, rw: string) => {
      if (lang === "fr") return fr;
      if (lang === "rw") return rw;
      return en;
    },
    [lang]
  );

  const [items, setItems] = useState<StockItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [activeTab, setActiveTab] = useState<"inventory" | "movements">("inventory");

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "LOW" | "OUT">("ALL");

  // Add / Edit Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StockItem | null>(null);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState<StockCategory>("Uniforms");
  const [unit, setUnit] = useState("pcs");
  const [quantity, setQuantity] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("10");
  const [unitCost, setUnitCost] = useState("0");
  const [location, setLocation] = useState("Main Store");
  const [savingItem, setSavingItem] = useState(false);

  // Stock Movement Modal
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [moveItemId, setMoveItemId] = useState("");
  const [moveType, setMoveType] = useState<MovementType>("in");
  const [moveQty, setMoveQty] = useState("1");
  const [moveUnitCost, setMoveUnitCost] = useState("0");
  const [moveRecipient, setMoveRecipient] = useState("");
  const [moveClass, setMoveClass] = useState("");
  const [moveNote, setMoveNote] = useState("");
  const [recordAsExpense, setRecordAsExpense] = useState(false);
  const [savingMove, setSavingMove] = useState(false);

  // Subscribe to stockItems
  useEffect(() => {
    if (!tenantKey) return;
    return onSnapshot(
      collection(db, "schools", tenantKey, "stockItems"),
      (snap) => {
        const list: StockItem[] = snap.docs.map((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const catRaw = String(raw.category || "Other") as StockCategory;
          return {
            id: d.id,
            name: String(raw.name || "Untitled Item").trim(),
            sku: String(raw.sku || "").trim(),
            category: CATEGORIES.includes(catRaw) ? catRaw : "Other",
            unit: String(raw.unit || "pcs").trim(),
            quantity: Math.max(0, Number(raw.quantity ?? 0) || 0),
            reorderLevel: Math.max(0, Number(raw.reorderLevel ?? 10) || 0),
            unitCost: Math.max(0, Number(raw.unitCost ?? 0) || 0),
            location: String(raw.location || "Main Store").trim(),
            updatedAt: toIso(raw.updatedAt ?? raw.createdAt),
          };
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        setItems(list);
      },
      (err) => {
        console.error(err);
        onNotify(
          tText(
            "Failed to load stock items.",
            "Échec du chargement du stock.",
            "Ntibyakunze gukura ibiri mu bubiko."
          ),
          true
        );
      }
    );
  }, [tenantKey, onNotify, tText]);

  // Subscribe to stockMovements
  useEffect(() => {
    if (!tenantKey) return;
    return onSnapshot(
      collection(db, "schools", tenantKey, "stockMovements"),
      (snap) => {
        const list: StockMovement[] = snap.docs.map((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const tRaw = String(raw.type || "in");
          const type: MovementType =
            tRaw === "out" || tRaw === "adjust" ? tRaw : "in";
          return {
            id: d.id,
            itemId: String(raw.itemId || ""),
            itemName: String(raw.itemName || ""),
            type,
            quantity: Math.max(0, Number(raw.quantity ?? 0) || 0),
            unitCost: Math.max(0, Number(raw.unitCost ?? 0) || 0),
            recipient: String(raw.recipient || ""),
            classStream: String(raw.classStream || ""),
            note: String(raw.note || ""),
            recordedBy: String(raw.recordedBy || accountantName),
            term: String(raw.term || term),
            academicYear: String(raw.academicYear || academicYear),
            createdAt: toIso(raw.createdAt),
          };
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setMovements(list);
      },
      () => {}
    );
  }, [tenantKey, accountantName, term, academicYear]);

  const kpis = useMemo(() => {
    let totalValue = 0;
    let lowCount = 0;
    let outCount = 0;
    items.forEach((it) => {
      totalValue += it.quantity * it.unitCost;
      if (it.quantity <= 0) outCount += 1;
      else if (it.quantity <= it.reorderLevel) lowCount += 1;
    });
    return {
      totalSkus: items.length,
      totalValue,
      lowCount,
      outCount,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== "ALL" && it.category !== categoryFilter) return false;
      if (statusFilter === "OUT" && it.quantity > 0) return false;
      if (statusFilter === "LOW" && (it.quantity <= 0 || it.quantity > it.reorderLevel)) return false;
      if (q) {
        const hay = `${it.name} ${it.sku} ${it.category} ${it.location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, statusFilter, search]);

  const openAddModal = () => {
    setEditingItem(null);
    setName("");
    setSku("");
    setCategory("Uniforms");
    setUnit("pcs");
    setQuantity("0");
    setReorderLevel("10");
    setUnitCost("0");
    setLocation("Main Store");
    setItemModalOpen(true);
  };

  const openEditModal = (item: StockItem) => {
    setEditingItem(item);
    setName(item.name);
    setSku(item.sku);
    setCategory(item.category);
    setUnit(item.unit);
    setQuantity(String(item.quantity));
    setReorderLevel(String(item.reorderLevel));
    setUnitCost(String(item.unitCost));
    setLocation(item.location);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey || !name.trim()) return;
    setSavingItem(true);
    try {
      const payload = {
        name: name.trim(),
        sku: sku.trim() || `STK-${Date.now().toString().slice(-5)}`,
        category,
        unit: unit.trim() || "pcs",
        quantity: Math.max(0, Number(quantity) || 0),
        reorderLevel: Math.max(0, Number(reorderLevel) || 0),
        unitCost: Math.max(0, Number(unitCost) || 0),
        location: location.trim() || "Main Store",
        updatedAt: serverTimestamp(),
      };
      if (editingItem) {
        await updateDoc(doc(db, "schools", tenantKey, "stockItems", editingItem.id), payload);
        onNotify(tText("Stock item updated.", "Article mis à jour.", "Ibintu byavuguruwe."));
      } else {
        const ref = await addDoc(collection(db, "schools", tenantKey, "stockItems"), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        if (payload.quantity > 0) {
          await addDoc(collection(db, "schools", tenantKey, "stockMovements"), {
            itemId: ref.id,
            itemName: payload.name,
            type: "in",
            quantity: payload.quantity,
            unitCost: payload.unitCost,
            recipient: "Opening Stock",
            classStream: "",
            note: "Initial stock entry",
            recordedBy: accountantName,
            recordedByEmail: accountantEmail,
            term,
            academicYear,
            createdAt: serverTimestamp(),
          });
        }
        onNotify(tText("Stock item added.", "Article ajouté.", "Ibintu byongewe mu bubiko."));
      }
      setItemModalOpen(false);
    } catch (err) {
      console.error(err);
      onNotify(tText("Could not save item.", "Impossible d'enregistrer.", "Ntibyakunze kubika."), true);
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (item: StockItem) => {
    if (!tenantKey) return;
    try {
      await deleteDoc(doc(db, "schools", tenantKey, "stockItems", item.id));
      onNotify(tText("Stock item deleted.", "Article supprimé.", "Byasibwe mu bubiko."));
    } catch (err) {
      console.error(err);
      onNotify(tText("Could not delete item.", "Suppression impossible.", "Ntibyakunze gusiba."), true);
    }
  };

  const openMoveModal = (item: StockItem, type: MovementType) => {
    setMoveItemId(item.id);
    setMoveType(type);
    setMoveQty(type === "adjust" ? String(item.quantity) : "1");
    setMoveUnitCost(String(item.unitCost));
    setMoveRecipient("");
    setMoveClass("");
    setMoveNote("");
    setRecordAsExpense(type === "in");
    setMoveModalOpen(true);
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey) return;
    const target = items.find((i) => i.id === moveItemId);
    if (!target) return;

    const rawQty = Math.max(0, Number(moveQty) || 0);
    const cost = Math.max(0, Number(moveUnitCost) || 0);
    let nextQty = target.quantity;
    let deltaLogged = rawQty;

    if (moveType === "in") {
      nextQty = target.quantity + rawQty;
    } else if (moveType === "out") {
      if (rawQty > target.quantity) {
        onNotify(
          tText(
            `Not enough stock (${target.quantity} ${target.unit} available).`,
            `Stock insuffisant (${target.quantity} ${target.unit} disponible).`,
            `Ntihahagije mu bubiko (${target.quantity} ${target.unit}).`
          ),
          true
        );
        return;
      }
      nextQty = target.quantity - rawQty;
    } else {
      deltaLogged = Math.abs(rawQty - target.quantity);
      nextQty = rawQty;
    }

    setSavingMove(true);
    try {
      await updateDoc(doc(db, "schools", tenantKey, "stockItems", target.id), {
        quantity: nextQty,
        unitCost: moveType === "in" && cost > 0 ? cost : target.unitCost,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, "schools", tenantKey, "stockMovements"), {
        itemId: target.id,
        itemName: target.name,
        type: moveType,
        quantity: deltaLogged,
        unitCost: cost,
        recipient: moveRecipient.trim() || (moveType === "in" ? "Supplier" : "School Store"),
        classStream: moveClass.trim(),
        note: moveNote.trim(),
        recordedBy: accountantName,
        recordedByEmail: accountantEmail,
        term,
        academicYear,
        createdAt: serverTimestamp(),
      });
      if (moveType === "in" && recordAsExpense && rawQty * cost > 0) {
        await addDoc(collection(db, "schools", tenantKey, "expenses"), {
          title: `Stock Restock: ${target.name} (${rawQty} ${target.unit})`,
          category: target.category,
          amount: rawQty * cost,
          paymentMethod: "Cash",
          status: "pending",
          accountantName,
          accountantEmail,
          term,
          academicYear,
          source: "stock_restock",
          createdAt: serverTimestamp(),
        });
      }
      onNotify(tText("Stock movement recorded.", "Mouvement enregistré.", "Ibyavuye/ibyageze byanditswe."));
      setMoveModalOpen(false);
    } catch (err) {
      console.error(err);
      onNotify(tText("Could not record movement.", "Erreur d'enregistrement.", "Ntibyakunze kwandika."), true);
    } finally {
      setSavingMove(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "SKU",
      "Item Name",
      "Category",
      "Location",
      "Unit",
      "Quantity",
      "Reorder Level",
      `Unit Cost (${currencyLabel})`,
      `Total Value (${currencyLabel})`,
    ];
    const rows = filteredItems.map((i) => [
      i.sku,
      i.name,
      i.category,
      i.location,
      i.unit,
      String(i.quantity),
      String(i.reorderLevel),
      String(i.unitCost),
      String(i.quantity * i.unitCost),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${tenantKey}-stock-inventory.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-900 to-emerald-800 text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
            {isFr ? "Gestion du Stock" : "Inventory & Stock Control"}
          </div>
          <h3 className="text-base sm:text-lg font-black">
            {isFr ? "Magasin Scolaire" : "School Stock Room"}{" "}
            <span className="text-xs font-semibold text-slate-200">
              · {academicYear} · {term}
            </span>
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
          >
            {isFr ? "Exporter CSV" : "Export CSV"}
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
          >
            + {isFr ? "Nouvel Article" : "Add Stock Item"}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-bold text-slate-500">
            {isFr ? "Articles Totaux" : "Total SKUs"}
          </div>
          <div className="text-xl font-black text-slate-900 tabular-nums mt-1">{kpis.totalSkus}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="text-[11px] font-bold text-emerald-800">
            {isFr ? "Valeur du Stock" : "Stock Valuation"}
          </div>
          <div className="text-xl font-black text-emerald-950 tabular-nums mt-1">
            {kpis.totalValue.toLocaleString()} {currencyLabel}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="text-[11px] font-bold text-amber-800">
            {isFr ? "Stock Faible" : "Low Stock"}
          </div>
          <div className="text-xl font-black text-amber-950 tabular-nums mt-1">{kpis.lowCount}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
          <div className="text-[11px] font-bold text-rose-800">
            {isFr ? "Rupture de Stock" : "Out of Stock"}
          </div>
          <div className="text-xl font-black text-rose-950 tabular-nums mt-1">{kpis.outCount}</div>
        </div>
      </div>

      {/* Filter & Sub-tab Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isFr ? "Rechercher article, SKU..." : "Search item, SKU, store..."}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 min-w-[180px]"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-slate-50"
          >
            <option value="ALL">{isFr ? "Toutes catégories" : "All Categories"}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | "LOW" | "OUT")}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-slate-50"
          >
            <option value="ALL">{isFr ? "Tous statuts" : "All Stock Levels"}</option>
            <option value="LOW">{isFr ? "Stock faible" : "Low Stock"}</option>
            <option value="OUT">{isFr ? "Rupture" : "Out of Stock"}</option>
          </select>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("inventory")}
            className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
              activeTab === "inventory" ? "bg-slate-900 text-white" : "text-slate-700"
            }`}
          >
            {isFr ? "Inventaire" : "Inventory"} ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("movements")}
            className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
              activeTab === "movements" ? "bg-slate-900 text-white" : "text-slate-700"
            }`}
          >
            {isFr ? "Mouvements" : "Movements"} ({movements.length})
          </button>
        </div>
      </div>

      {/* Inventory Table */}
      {activeTab === "inventory" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 text-[10px] font-black uppercase text-slate-700 border-b">
              <tr>
                <th className="p-3">{isFr ? "Article" : "Item"}</th>
                <th className="p-3">{isFr ? "Catégorie" : "Category"}</th>
                <th className="p-3 text-right">{isFr ? "Quantité" : "Qty"}</th>
                <th className="p-3 text-right">{isFr ? "Coût Unit." : "Unit Cost"}</th>
                <th className="p-3 text-right">{isFr ? "Valeur" : "Value"}</th>
                <th className="p-3">{isFr ? "État" : "Status"}</th>
                <th className="p-3 text-right">{isFr ? "Actions" : "Actions"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-semibold">
              {filteredItems.map((it) => {
                const isOut = it.quantity <= 0;
                const isLow = !isOut && it.quantity <= it.reorderLevel;
                return (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="font-black text-slate-900">{it.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {it.sku} · {it.location}
                      </div>
                    </td>
                    <td className="p-3 text-slate-700">{it.category}</td>
                    <td className="p-3 text-right font-mono font-black tabular-nums">
                      {it.quantity} {it.unit}
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {it.unitCost.toLocaleString()} {currencyLabel}
                    </td>
                    <td className="p-3 text-right font-mono font-black tabular-nums text-emerald-800">
                      {(it.quantity * it.unitCost).toLocaleString()} {currencyLabel}
                    </td>
                    <td className="p-3">
                      {isOut ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                          {isFr ? "Rupture" : "Out"}
                        </span>
                      ) : isLow ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900">
                          {isFr ? "Faible" : "Low"}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                          OK
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openMoveModal(it, "in")}
                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black cursor-pointer"
                      >
                        + In
                      </button>
                      <button
                        type="button"
                        onClick={() => openMoveModal(it, "out")}
                        className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black cursor-pointer"
                      >
                        - Out
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(it)}
                        className="px-2 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 text-[10px] font-black cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(it)}
                        className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-black cursor-pointer"
                      >
                        Del
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    {isFr ? "Aucun article en stock." : "No stock items found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Movements Log */}
      {activeTab === "movements" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 text-[10px] font-black uppercase text-slate-700 border-b">
              <tr>
                <th className="p-3">{isFr ? "Type" : "Type"}</th>
                <th className="p-3">{isFr ? "Article" : "Item"}</th>
                <th className="p-3 text-right">{isFr ? "Qté" : "Qty"}</th>
                <th className="p-3">{isFr ? "Destinataire / Classe" : "Recipient / Class"}</th>
                <th className="p-3">{isFr ? "Par" : "Recorded By"}</th>
                <th className="p-3">{isFr ? "Date" : "Date"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-semibold">
              {movements.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        m.type === "in"
                          ? "bg-emerald-100 text-emerald-800"
                          : m.type === "out"
                          ? "bg-indigo-100 text-indigo-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {m.type}
                    </span>
                  </td>
                  <td className="p-3 font-black text-slate-900">{m.itemName}</td>
                  <td className="p-3 text-right font-mono font-black tabular-nums">
                    {m.type === "in" ? "+" : m.type === "out" ? "-" : "="}
                    {m.quantity}
                  </td>
                  <td className="p-3 text-slate-700">
                    {m.recipient} {m.classStream ? `· ${m.classStream}` : ""}
                  </td>
                  <td className="p-3 text-slate-600">{m.recordedBy}</td>
                  <td className="p-3 text-slate-500">{new Date(m.createdAt).toLocaleString()}</td>
                </tr>
              ))}
              {movements.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    {isFr ? "Aucun mouvement enregistré." : "No stock movements yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveItem}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-2">
              <h4 className="text-sm font-black text-slate-900">
                {editingItem
                  ? isFr ? "Modifier l'Article" : "Edit Stock Item"
                  : isFr ? "Ajouter un Article" : "Add Stock Item"}
              </h4>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="text-xs font-bold text-slate-500 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="font-bold text-slate-700">{isFr ? "Nom" : "Item Name"}</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700">SKU</label>
                  <input
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="UNF-P6"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">{isFr ? "Catégorie" : "Category"}</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as StockCategory)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700">{isFr ? "Quantité" : "Quantity"}</label>
                  <input
                    type="number"
                    min="0"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">{isFr ? "Unité" : "Unit"}</label>
                  <input
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">{isFr ? "Seuil" : "Reorder"}</label>
                  <input
                    type="number"
                    min="0"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700">
                    {isFr ? "Coût unitaire" : "Unit Cost"} ({currencyLabel})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">{isFr ? "Emplacement" : "Location"}</label>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {savingItem ? "..." : isFr ? "Enregistrer" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Movement Modal */}
      {moveModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMovement}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-2">
              <h4 className="text-sm font-black text-slate-900">
                {moveType === "in"
                  ? isFr ? "Entrée de Stock" : "Stock In (Restock)"
                  : moveType === "out"
                  ? isFr ? "Sortie de Stock" : "Stock Out (Issue)"
                  : isFr ? "Ajustement" : "Adjust Quantity"}
              </h4>
              <button
                type="button"
                onClick={() => setMoveModalOpen(false)}
                className="text-xs font-bold text-slate-500 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700">
                    {moveType === "adjust"
                      ? isFr ? "Nouveau total" : "New Total Qty"
                      : isFr ? "Quantité" : "Quantity"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={moveQty}
                    onChange={(e) => setMoveQty(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">
                    {isFr ? "Coût unitaire" : "Unit Cost"} ({currencyLabel})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={moveUnitCost}
                    onChange={(e) => setMoveUnitCost(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700">
                    {isFr ? "Destinataire / Fournisseur" : "Recipient / Supplier"}
                  </label>
                  <input
                    value={moveRecipient}
                    onChange={(e) => setMoveRecipient(e.target.value)}
                    placeholder={moveType === "in" ? "Supplier name" : "Student / Teacher"}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">{isFr ? "Classe" : "Class"}</label>
                  <input
                    value={moveClass}
                    onChange={(e) => setMoveClass(e.target.value)}
                    placeholder="P6 / S1"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">{isFr ? "Note" : "Note"}</label>
                <input
                  value={moveNote}
                  onChange={(e) => setMoveNote(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              {moveType === "in" && (
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={recordAsExpense}
                    onChange={(e) => setRecordAsExpense(e.target.checked)}
                  />
                  {isFr
                    ? "Enregistrer aussi comme dépense en attente"
                    : "Also log restock cost as a pending expense"}
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMoveModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={savingMove}
                className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {savingMove ? "..." : isFr ? "Confirmer" : "Confirm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
