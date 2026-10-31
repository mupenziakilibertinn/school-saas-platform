"use client";

import React, { useState } from "react";

interface SchoolTenant {
  id: string;
  schoolName: string;
  tenantCode: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
  licenseStatus: "Trial" | "Paid" | "Frozen";
}

export default function SuperAdminDashboard() {
  const [activeTab, setActiveTab] = useState<"register" | "list">("register");

  const [schools, setSchools] = useState<SchoolTenant[]>([
    {
      id: "1",
      schoolName: "New Generation School",
      tenantCode: "NGS-001",
      ownerEmail: "mupenzakilibertin@gmail.com",
      ownerPhone: "+250785379994",
      ownerPassword: "MasterPassword123!",
      licenseStatus: "Paid",
    },
  ]);

  const [editingId, setEditingId] = useState<string | null>(null);

  const [schoolName, setSchoolName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [licenseStatus, setLicenseStatus] = useState<"Trial" | "Paid">("Trial");

  const handleRegisterOrUpdate = (e: React.FormEvent) => {
    e.preventDefault();

    if (!schoolName || !ownerEmail || !ownerPhone || !ownerPassword) {
      alert("Please fill in all mandatory fields (School Name, Owner Email, Phone, and Password).");
      return;
    }

    if (editingId) {
      setSchools(
        schools.map((s) => {
          if (s.id === editingId) {
            return {
              ...s,
              schoolName,
              ownerEmail,
              ownerPhone,
              ownerPassword,
              licenseStatus: licenseStatus as any,
            };
          }
          return s;
        })
      );
      alert("School tenant credentials updated successfully!");
      setEditingId(null);
    } else {
      const newTenant: SchoolTenant = {
        id: Date.now().toString(),
        schoolName,
        tenantCode: `SCH-${Math.floor(1000 + Math.random() * 9000)}`,
        ownerEmail,
        ownerPhone,
        ownerPassword,
        licenseStatus,
      };

      setSchools([...schools, newTenant]);
      alert(`School registered successfully! Code: ${newTenant.tenantCode}`);
    }

    setSchoolName("");
    setOwnerEmail("");
    setOwnerPhone("");
    setOwnerPassword("");
    setLicenseStatus("Trial");
    setActiveTab("list");
  };

  const handleEdit = (school: SchoolTenant) => {
    setEditingId(school.id);
    setSchoolName(school.schoolName);
    setOwnerEmail(school.ownerEmail);
    setOwnerPhone(school.ownerPhone);
    setOwnerPassword(school.ownerPassword);
    setLicenseStatus(school.licenseStatus === "Frozen" ? "Trial" : (school.licenseStatus as any));
    setActiveTab("register");
  };

  const handleToggleFreeze = (id: string) => {
    setSchools(
      schools.map((s) => {
        if (s.id === id) {
          const nextStatus = s.licenseStatus === "Frozen" ? "Paid" : "Frozen";
          return { ...s, licenseStatus: nextStatus };
        }
        return s;
      })
    );
  };

  const handleToggleTrialPaid = (id: string) => {
    setSchools(
      schools.map((s) => {
        if (s.id === id) {
          const nextStatus = s.licenseStatus === "Trial" ? "Paid" : "Trial";
          return { ...s, licenseStatus: nextStatus };
        }
        return s;
      })
    );
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to permanently delete this school tenant?")) {
      setSchools(schools.filter((s) => s.id !== id));
    }
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 font-sans pb-16">
      {/* Master Header with Ocean Slate Gradient Theme */}
      <header className="bg-ocean-slate text-white px-8 py-6 shadow-md flex flex-wrap justify-between items-center gap-4 border-b border-slate-800">
        <div>
          <div className="flex items-center space-x-3">
            <span className="bg-white/10 backdrop-blur text-white font-black text-xs px-2.5 py-1 rounded tracking-wider uppercase border border-white/20">MASTER CONTROL</span>
            <h1 className="text-2xl font-extrabold tracking-tight">SUPER ADMIN CONSOLE</h1>
          </div>
          <p className="text-xs text-blue-100 mt-1">Tenant Provisioning & Owner Login Governance Engine</p>
        </div>

        {/* Master Credentials Box */}
        <div className="bg-slate-900/90 p-3.5 rounded-xl border border-slate-700 text-xs space-y-1 font-mono">
          <p className="font-bold text-amber-400">👑 Master Developer Credentials</p>
          <p className="text-slate-300">Login Email: <span className="text-emerald-400 font-semibold">mupenzakilibertin@gmail.com</span></p>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="bg-slate-900 border-b border-slate-800 px-8 py-3 flex space-x-4 shadow-sm">
        <button
          onClick={() => {
            setActiveTab("register");
            if (!editingId) {
              setSchoolName("");
              setOwnerEmail("");
              setOwnerPhone("");
              setOwnerPassword("");
            }
          }}
          className={`px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-sm ${
            activeTab === "register" ? "bg-teal-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
          }`}
        >
          {editingId ? "✏️ Edit School Tenant" : "➕ Register New School"}
        </button>
        <button
          onClick={() => setActiveTab("list")}
          className={`px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-sm ${
            activeTab === "list" ? "bg-teal-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700"
          }`}
        >
          📋 Registered Schools ({schools.length})
        </button>
      </nav>

      <main className="p-8 max-w-7xl mx-auto space-y-8">
        
        {/* PART 1: REGISTER / EDIT SCHOOL FORM */}
        {activeTab === "register" && (
          <section className="bg-slate-900 p-8 rounded-2xl border border-slate-800 shadow-xl space-y-6 max-w-3xl mx-auto">
            <div className="border-b border-slate-800 pb-4 flex justify-between items-center">
              <div>
                <h2 className="text-lg font-extrabold text-slate-100">
                  {editingId ? "✏️ Edit School Tenant Credentials" : "🏫 Register New School Tenant"}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">Enter school credentials and editable owner login password.</p>
              </div>
              {editingId && (
                <button
                  onClick={() => {
                    setEditingId(null);
                    setSchoolName("");
                    setOwnerEmail("");
                    setOwnerPhone("");
                    setOwnerPassword("");
                    setActiveTab("list");
                  }}
                  className="px-3 py-1.5 bg-slate-800 text-slate-300 text-xs font-bold rounded-lg border border-slate-700"
                >
                  Cancel
                </button>
              )}
            </div>

            <form onSubmit={handleRegisterOrUpdate} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">School Name *</label>
                <input
                  type="text"
                  placeholder="e.g. New Generation School"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Owner Login Email *</label>
                  <input
                    type="email"
                    placeholder="owner@school.rw"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100 focus:border-teal-500 focus:outline-none font-semibold text-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Owner Phone Number *</label>
                  <input
                    type="text"
                    placeholder="+250 788..."
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100 focus:border-teal-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Owner Login Password (Editable & Visible) *</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter secure password"
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100 focus:border-teal-500 focus:outline-none pr-16 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px] font-bold border border-slate-700"
                    >
                      {showPassword ? "🙈 Hide" : "👁️ View"}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Initial License Status *</label>
                  <select
                    value={licenseStatus}
                    onChange={(e) => setLicenseStatus(e.target.value as any)}
                    className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-bold text-slate-200 focus:border-teal-500 focus:outline-none"
                  >
                    <option value="Trial">Trial</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button
                  type="submit"
                  className="px-8 py-3 bg-teal-600 hover:bg-teal-500 text-white font-extrabold text-xs rounded-xl transition shadow-md"
                >
                  {editingId ? "💾 Save Changes" : "🚀 Register School & Save Credentials"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* PART 2: REGISTERED SCHOOLS LIST & GOVERNANCE */}
        {activeTab === "list" && (
          <section className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-extrabold text-slate-100">📋 Registered Schools & License Control</h2>
              <button
                onClick={() => setActiveTab("register")}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl shadow"
              >
                + Register New School
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-xl">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-950 text-xs uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-4">School & Code</th>
                    <th className="px-6 py-4">Owner Login Credentials (Editable Password)</th>
                    <th className="px-6 py-4">Phone Number</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Super Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {schools.map((school) => (
                    <tr key={school.id} className="hover:bg-slate-800/50 transition">
                      <td className="px-6 py-4">
                        <p className="font-bold text-slate-100">{school.schoolName}</p>
                        <p className="text-xs font-mono text-slate-400">{school.tenantCode}</p>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs">
                        <p className="text-emerald-400 font-semibold">{school.ownerEmail}</p>
                        <p className="text-slate-400">Pass: <span className="font-bold text-slate-200">{school.ownerPassword}</span></p>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-slate-400">{school.ownerPhone}</td>
                      <td className="px-6 py-4">
                        {school.licenseStatus === "Frozen" && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20">
                            ❄️ Frozen
                          </span>
                        )}
                        {school.licenseStatus === "Paid" && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-500/10 text-teal-400 border border-teal-500/20">
                            ✓ Paid
                          </span>
                        )}
                        {school.licenseStatus === "Trial" && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                            ⏳ Trial
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleToggleTrialPaid(school.id)}
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-lg transition"
                        >
                          {school.licenseStatus === "Paid" ? "Set Trial" : "Set Paid"}
                        </button>
                        <button
                          onClick={() => handleToggleFreeze(school.id)}
                          className={`px-3 py-1.5 text-white text-xs font-bold rounded-lg transition ${
                            school.licenseStatus === "Frozen" ? "bg-teal-600 hover:bg-teal-500" : "bg-slate-800 hover:bg-slate-700 border border-slate-700"
                          }`}
                        >
                          {school.licenseStatus === "Frozen" ? "Unfreeze" : "Freeze"}
                        </button>
                        <button
                          onClick={() => handleEdit(school)}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(school.id)}
                          className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}