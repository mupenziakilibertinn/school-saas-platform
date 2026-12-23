"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

interface LibraryRoomProps {
  schoolId: string;
}

interface BookRecord {
  id: string;
  schoolId: string;
  title: string;
  authorOrCode: string;
  category: string;
  totalCopies: number;
  borrowedCount: number;
  currentBorrower: string;
  borrowerClass: string;
  dueDate: string;
  createdAt?: string;
}

function normalizeTenantId(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

export default function LibraryRoom({ schoolId }: LibraryRoomProps) {
  const tenantKey = useMemo(() => normalizeTenantId(schoolId), [schoolId]);

  const [books, setBooks] = useState<BookRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Add Book Form
  const [title, setTitle] = useState<string>("");
  const [authorOrCode, setAuthorOrCode] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [totalCopies, setTotalCopies] = useState<string>("1");

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [filterMode, setFilterMode] = useState<"ALL" | "AVAILABLE" | "BORROWED">("ALL");

  // Per-book issue inputs
  const [borrowerName, setBorrowerName] = useState<Record<string, string>>({});
  const [borrowerClass, setBorrowerClass] = useState<Record<string, string>>({});
  const [borrowDueDate, setBorrowDueDate] = useState<Record<string, string>>({});

  const loadBooks = useCallback(async () => {
    if (!tenantKey) return;
    setLoading(true);
    setErrorMessage("");

    try {
      const snap = await getDocs(
        query(collection(db, "library_books"), where("schoolId", "==", tenantKey))
      );
      const list: BookRecord[] = snap.docs.map((d) => {
        const raw = d.data();
        const copies = Math.max(1, Number(raw.totalCopies || 1));
        const borrowed = Math.max(
          0,
          Math.min(copies, Number(raw.borrowedCount || (raw.status === "Borrowed" ? 1 : 0)))
        );
        return {
          id: d.id,
          schoolId: String(raw.schoolId || tenantKey),
          title: String(raw.title || ""),
          authorOrCode: String(raw.authorOrCode || ""),
          category: String(raw.category || ""),
          totalCopies: copies,
          borrowedCount: borrowed,
          currentBorrower: String(raw.currentBorrower || raw.borrowedBy || ""),
          borrowerClass: String(raw.borrowerClass || ""),
          dueDate: String(raw.dueDate || ""),
          createdAt: String(raw.createdAt || ""),
        };
      });
      setBooks(list);
    } catch (err) {
      console.error(err);
      setErrorMessage("Could not load library catalog for this school.");
    } finally {
      setLoading(false);
    }
  }, [tenantKey]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantKey || !title.trim()) return;
    setStatusMessage("");
    setErrorMessage("");

    const copies = Math.max(1, Number(totalCopies || 1));

    try {
      await addDoc(collection(db, "library_books"), {
        schoolId: tenantKey,
        title: title.trim(),
        authorOrCode: authorOrCode.trim(),
        category: category.trim(),
        totalCopies: copies,
        borrowedCount: 0,
        currentBorrower: "",
        borrowerClass: "",
        dueDate: "",
        createdAt: new Date().toISOString(),
      });

      setTitle("");
      setAuthorOrCode("");
      setCategory("");
      setTotalCopies("1");
      setStatusMessage("Book added to school library catalog.");
      await loadBooks();
    } catch (err) {
      console.error(err);
      setErrorMessage("Failed to add book.");
    }
  };

  const handleIssueCopy = async (book: BookRecord) => {
    setStatusMessage("");
    setErrorMessage("");

    const available = book.totalCopies - book.borrowedCount;
    if (available <= 0) {
      setErrorMessage("No copies available for this book.");
      return;
    }

    const holder = (borrowerName[book.id] || "").trim();
    if (!holder) {
      setErrorMessage("Enter borrower name before issuing a copy.");
      return;
    }

    const holderClass = (borrowerClass[book.id] || "").trim();
    const due = (borrowDueDate[book.id] || "").trim();
    const nextBorrowed = book.borrowedCount + 1;

    try {
      await updateDoc(doc(db, "library_books", book.id), {
        borrowedCount: nextBorrowed,
        currentBorrower: holder,
        borrowerClass: holderClass,
        dueDate: due,
      });

      setBorrowerName((prev) => ({ ...prev, [book.id]: "" }));
      setBorrowerClass((prev) => ({ ...prev, [book.id]: "" }));
      setBorrowDueDate((prev) => ({ ...prev, [book.id]: "" }));
      setStatusMessage(`Issued "${book.title}" to ${holder}.`);
      await loadBooks();
    } catch (err) {
      console.error(err);
      setErrorMessage("Failed to issue book copy.");
    }
  };

  const handleReturnCopy = async (book: BookRecord) => {
    setStatusMessage("");
    setErrorMessage("");

    if (book.borrowedCount <= 0) return;
    const nextBorrowed = Math.max(0, book.borrowedCount - 1);

    try {
      await updateDoc(doc(db, "library_books", book.id), {
        borrowedCount: nextBorrowed,
        currentBorrower: nextBorrowed === 0 ? "" : book.currentBorrower,
        borrowerClass: nextBorrowed === 0 ? "" : book.borrowerClass,
        dueDate: nextBorrowed === 0 ? "" : book.dueDate,
      });
      setStatusMessage(`Returned one copy of "${book.title}".`);
      await loadBooks();
    } catch (err) {
      console.error(err);
      setErrorMessage("Failed to record book return.");
    }
  };

  const handleDeleteBook = async (id: string) => {
    setStatusMessage("");
    setErrorMessage("");
    try {
      await deleteDoc(doc(db, "library_books", id));
      setBooks((prev) => prev.filter((b) => b.id !== id));
      setStatusMessage("Book removed from catalog.");
    } catch (err) {
      console.error(err);
      setErrorMessage("Failed to remove book.");
    }
  };

  const filteredBooks = useMemo(() => {
    return books.filter((b) => {
      const available = b.totalCopies - b.borrowedCount;
      if (filterMode === "AVAILABLE" && available <= 0) return false;
      if (filterMode === "BORROWED" && b.borrowedCount <= 0) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay =
          `${b.title} ${b.authorOrCode} ${b.category} ${b.currentBorrower} ${b.borrowerClass}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [books, filterMode, searchTerm]);

  const stats = useMemo(() => {
    const titles = books.length;
    const totalCopiesSum = books.reduce((s, b) => s + b.totalCopies, 0);
    const borrowedCopiesSum = books.reduce((s, b) => s + b.borrowedCount, 0);
    const availableCopiesSum = totalCopiesSum - borrowedCopiesSum;
    return { titles, totalCopiesSum, borrowedCopiesSum, availableCopiesSum };
  }, [books]);

  return (
    <div className="bg-white rounded-2xl border-2 border-slate-800 p-5 shadow-md space-y-5 text-slate-900">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-base font-black uppercase tracking-wide text-slate-900">
            School Library & Book Loans
          </h2>
          <p className="text-xs text-slate-500">
            Tenant scope: <span className="font-mono font-bold text-slate-800">{tenantKey}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-black">
          <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800">
            Titles: {stats.titles}
          </span>
          <span className="px-3 py-1 rounded-lg bg-emerald-100 text-emerald-900">
            Available: {stats.availableCopiesSum}
          </span>
          <span className="px-3 py-1 rounded-lg bg-amber-100 text-amber-900">
            Borrowed: {stats.borrowedCopiesSum}
          </span>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold">
          {errorMessage}
        </div>
      )}

      {/* Add Book Form */}
      <form onSubmit={handleAddBook} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
        <input
          type="text"
          required
          placeholder="Book Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold sm:col-span-2"
        />
        <input
          type="text"
          placeholder="Author / Code"
          value={authorOrCode}
          onChange={(e) => setAuthorOrCode(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
        />
        <input
          type="text"
          placeholder="Subject / Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
        />
        <input
          type="number"
          min={1}
          placeholder="Copies"
          value={totalCopies}
          onChange={(e) => setTotalCopies(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
        />
        <button
          type="submit"
          className="bg-slate-900 hover:bg-slate-800 text-white font-black uppercase text-xs px-4 py-2 rounded-xl cursor-pointer"
        >
          Add Book
        </button>
      </form>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <input
          type="text"
          placeholder="Search title, author, category, borrower..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="border-2 border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold w-full sm:w-72"
        />
        <select
          value={filterMode}
          onChange={(e) =>
            setFilterMode(e.target.value as "ALL" | "AVAILABLE" | "BORROWED")
          }
          className="border-2 border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold bg-white"
        >
          <option value="ALL">All Books</option>
          <option value="AVAILABLE">Available Copies</option>
          <option value="BORROWED">Currently Borrowed</option>
        </select>
      </div>

      {loading ? (
        <div className="py-8 text-center text-xs font-bold text-slate-500">
          Loading library catalog...
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-300 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 uppercase text-[10px] font-black text-slate-700 border-b">
              <tr>
                <th className="p-3">Title & Category</th>
                <th className="p-3">Author / Code</th>
                <th className="p-3">Stock</th>
                <th className="p-3">Current Loan</th>
                <th className="p-3">Issue / Return</th>
                <th className="p-3 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y font-semibold">
              {filteredBooks.map((book) => {
                const available = book.totalCopies - book.borrowedCount;
                return (
                  <tr key={book.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="font-black text-slate-900">{book.title}</div>
                      {book.category && (
                        <div className="text-[11px] text-slate-500">{book.category}</div>
                      )}
                    </td>
                    <td className="p-3">{book.authorOrCode || "—"}</td>
                    <td className="p-3">
                      <span className="font-black text-emerald-700">{available}</span>
                      <span className="text-slate-400"> / {book.totalCopies}</span>
                    </td>
                    <td className="p-3">
                      {book.borrowedCount > 0 ? (
                        <div className="space-y-0.5">
                          <div className="font-bold text-amber-800">
                            {book.borrowedCount} out • {book.currentBorrower || "Reader"}
                          </div>
                          {(book.borrowerClass || book.dueDate) && (
                            <div className="text-[11px] text-slate-500">
                              {[book.borrowerClass, book.dueDate ? `Due: ${book.dueDate}` : ""]
                                .filter(Boolean)
                                .join(" • ")}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">None borrowed</span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {available > 0 && (
                          <>
                            <input
                              type="text"
                              placeholder="Borrower"
                              value={borrowerName[book.id] || ""}
                              onChange={(e) =>
                                setBorrowerName((prev) => ({
                                  ...prev,
                                  [book.id]: e.target.value,
                                }))
                              }
                              className="border border-slate-300 rounded-lg px-2 py-1 text-xs w-24"
                            />
                            <input
                              type="text"
                              placeholder="Class"
                              value={borrowerClass[book.id] || ""}
                              onChange={(e) =>
                                setBorrowerClass((prev) => ({
                                  ...prev,
                                  [book.id]: e.target.value,
                                }))
                              }
                              className="border border-slate-300 rounded-lg px-2 py-1 text-xs w-16"
                            />
                            <input
                              type="date"
                              value={borrowDueDate[book.id] || ""}
                              onChange={(e) =>
                                setBorrowDueDate((prev) => ({
                                  ...prev,
                                  [book.id]: e.target.value,
                                }))
                              }
                              className="border border-slate-300 rounded-lg px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleIssueCopy(book)}
                              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-[10px] uppercase px-2.5 py-1 rounded-lg cursor-pointer"
                            >
                              Issue
                            </button>
                          </>
                        )}
                        {book.borrowedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleReturnCopy(book)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase px-2.5 py-1 rounded-lg cursor-pointer"
                          >
                            Return 1
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteBook(book.id)}
                        className="text-rose-600 hover:underline font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredBooks.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    No library books match for this school yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}