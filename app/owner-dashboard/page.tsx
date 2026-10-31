"use client";

import React, { useState } from "react";
import OverviewRoom from "@/components/owner-dashboard/OverviewRoom";
import SchoolSettingsRoom from "@/components/owner-dashboard/SchoolSettingsRoom";
import StaffManagementRoom from "@/components/owner-dashboard/StaffManagementRoom";
import StudentRegistrationRoom from "@/components/owner-dashboard/StudentRegistrationRoom";
import PromotionRepeatRoom from "@/components/owner-dashboard/PromotionRepeatRoom";
import AcademicControlRoom from "@/components/owner-dashboard/AcademicControlRoom";
import TimetableRoom from "@/components/owner-dashboard/TimetableRoom";
import MarkAnalysisRoom from "@/components/owner-dashboard/MarkAnalysisRoom";
import ReportCardRoom from "@/components/owner-dashboard/ReportCardRoom";

type RoomType = "overview" | "staff" | "students" | "timetable" | "promotion" | "academic" | "analysis" | "reportCards" | "settings";
type ViewMode = "small" | "medium" | "large";

export default function OwnerDashboardHub() {
  const [activeRoom, setActiveRoom] = useState<RoomType>("overview");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // Accessibility View Mode Preference State
  const [viewMode, setViewMode] = useState<ViewMode>("medium");

  const handleSelectRoom = (room: RoomType) => {
    setActiveRoom(room);
    setIsSidebarOpen(false); // Auto-collapse to workspace
  };

  const getRoomTitle = () => {
    switch (activeRoom) {
      case "overview": return "Executive Welcome & Overview";
      case "staff": return "Staff & Teacher Assignment Console";
      case "students": return "Student Enrollment & Registry";
      case "timetable": return "Class Timetable & Master Schedules";
      case "promotion": return "Promotion, Repetition & Transfers";
      case "academic": return "Academic Year & Term Governance";
      case "analysis": return "Performance Mark Analysis";
      case "reportCards": return "Official Terminal Report Cards";
      case "settings": return "Secured School Profile & Settings";
    }
  };

  // Dynamic scaling class generator for visual comfort / eye preferences
  const getViewModeClasses = () => {
    switch (viewMode) {
      case "small":
        return "text-[11px]";
      case "large":
        return "text-base md:text-lg";
      case "medium":
      default:
        return "text-xs md:text-sm";
    }
  };

  return (
    <div className={`min-h-screen bg-[#E0F2FE] text-slate-900 font-sans flex flex-col md:flex-row relative overflow-x-hidden selection:bg-amber-500 selection:text-white ${getViewModeClasses()}`}>
      
      {/* 1. PREMIUM ROYAL BLUE SIDEBAR */}
      {isSidebarOpen && (
        <aside className="w-full md:w-80 bg-gradient-to-b from-blue-950 via-indigo-950 to-slate-900 text-white border-r border-blue-800/80 p-6 flex flex-col justify-between shrink-0 shadow-2xl z-30">
          <div className="space-y-6">
            
            {/* Tenant Branding Header */}
            <div className="flex justify-between items-start pb-5 border-b border-blue-800/80">
              <div>
                <h1 className="text-xl font-black tracking-tight text-white leading-snug">New Generation School</h1>
                <p className="text-xs text-blue-300 font-mono mt-1">Executive Portal</p>
              </div>

              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-2 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs transition border border-blue-700 shadow-sm shrink-0 ml-2"
                title="Collapse Menu"
              >
                ✕
              </button>
            </div>

            {/* Navigation Rooms Menu */}
            <nav className="space-y-2">
              <button
                onClick={() => handleSelectRoom("overview")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 mb-2 shadow-md ${
                  activeRoom === "overview" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">🏠</span>
                <span>Dashboard Overview</span>
              </button>

              <p className="text-[11px] font-black text-amber-300 uppercase tracking-wider px-3 pt-2 pb-1">Management Rooms</p>

              <button
                onClick={() => handleSelectRoom("staff")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                  activeRoom === "staff" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">👨‍🏫</span>
                <span>Staff & Teacher Assignment</span>
              </button>

              <button
                onClick={() => handleSelectRoom("students")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                  activeRoom === "students" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">👨‍🎓</span>
                <span>Student Registration</span>
              </button>

              <button
                onClick={() => handleSelectRoom("timetable")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                  activeRoom === "timetable" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">📆</span>
                <span>Timetable & Schedules</span>
              </button>

              <button
                onClick={() => handleSelectRoom("promotion")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                  activeRoom === "promotion" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">🔄</span>
                <span>Promotion & Repetitions</span>
              </button>

              <button
                onClick={() => handleSelectRoom("academic")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                  activeRoom === "academic" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">📅</span>
                <span>Academic Year & Terms</span>
              </button>

              <button
                onClick={() => handleSelectRoom("analysis")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                  activeRoom === "analysis" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">📊</span>
                <span>Mark Analysis</span>
              </button>

              <button
                onClick={() => handleSelectRoom("reportCards")}
                className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                  activeRoom === "reportCards" 
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-amber-950/50 border border-amber-400" 
                    : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                }`}
              >
                <span className="text-base">📑</span>
                <span>Official Report Cards</span>
              </button>

              {/* SECURED SETTINGS SECTION */}
              <div className="pt-4 mt-4 border-t border-blue-800/80">
                <p className="text-[11px] font-black text-amber-400 uppercase tracking-wider px-3 pb-1">Security & Config</p>
                <button
                  onClick={() => handleSelectRoom("settings")}
                  className={`w-full text-left px-4 py-3.5 rounded-xl font-black transition flex items-center space-x-3 shadow-md ${
                    activeRoom === "settings" 
                      ? "bg-gradient-to-r from-zinc-700 to-zinc-800 text-amber-300 shadow-zinc-950/50 border border-amber-400" 
                      : "bg-blue-900/60 text-white hover:bg-blue-800/80 border border-blue-700/50"
                  }`}
                >
                  <span className="text-base">⚙️</span>
                  <span>School Profile & Settings</span>
                </button>
              </div>
            </nav>
          </div>

          <div className="pt-6 border-t border-blue-800/80 text-xs text-blue-300 flex justify-between items-center font-bold">
            <span>Rwandan SaaS v2.4</span>
            <span className="text-amber-400 font-mono">Encrypted</span>
          </div>
        </aside>
      )}

      {/* 2. EXECUTIVE WORKSPACE CONTAINER */}
      <main className="flex-1 bg-[#E0F2FE] p-6 md:p-10 max-w-7xl mx-auto overflow-y-auto relative w-full shadow-2xl space-y-6">
        
        {/* Floating Top Control Bar with View Mode Accessibility Switcher */}
        {!isSidebarOpen && activeRoom !== "overview" && (
          <div className="flex flex-wrap items-center justify-between bg-white px-6 py-4 rounded-2xl border border-slate-300 shadow-lg sticky top-0 z-20 gap-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setIsSidebarOpen(true)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition flex items-center space-x-2 shadow-sm group"
                title="Return to Menu / Back"
              >
                <span className="group-hover:-translate-x-0.5 transition-transform">←</span>
                <span>Back to Menu</span>
              </button>

              <div className="h-4 w-px bg-slate-300 hidden sm:block"></div>

              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-slate-500 uppercase tracking-wider hidden sm:inline">Active Room:</span>
                <span className="font-extrabold text-amber-900 bg-amber-100 border border-amber-300 px-3 py-1 rounded-lg">
                  {getRoomTitle()}
                </span>
              </div>
            </div>

            {/* ACCESSIBILITY VIEW MODE SWITCHER (Compact, Normal, Large) */}
            <div className="flex items-center space-x-2 bg-slate-100 p-1.5 rounded-xl border border-slate-300">
              <span className="font-bold text-slate-500 px-2 uppercase hidden lg:inline">👁️ View:</span>
              <button
                type="button"
                onClick={() => setViewMode("small")}
                className={`px-2.5 py-1 rounded-lg font-black transition ${
                  viewMode === "small" ? "bg-blue-600 text-white shadow" : "text-slate-700 hover:bg-slate-200"
                }`}
              >
                Compact
              </button>
              <button
                type="button"
                onClick={() => setViewMode("medium")}
                className={`px-2.5 py-1 rounded-lg font-black transition ${
                  viewMode === "medium" ? "bg-blue-600 text-white shadow" : "text-slate-700 hover:bg-slate-200"
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => setViewMode("large")}
                className={`px-2.5 py-1 rounded-lg font-black transition ${
                  viewMode === "large" ? "bg-blue-600 text-white shadow" : "text-slate-700 hover:bg-slate-200"
                }`}
              >
                Large (Access)
              </button>
            </div>
          </div>
        )}

        {/* Room Renderer */}
        <div className="transition-all duration-300">
          {activeRoom === "overview" && <OverviewRoom onOpenMenu={() => setIsSidebarOpen(true)} />}
          {activeRoom === "staff" && <StaffManagementRoom />}
          {activeRoom === "students" && <StudentRegistrationRoom />}
          {activeRoom === "timetable" && <TimetableRoom />}
          {activeRoom === "promotion" && <PromotionRepeatRoom />}
          {activeRoom === "academic" && <AcademicControlRoom />}
          {activeRoom === "analysis" && <MarkAnalysisRoom />}
          {activeRoom === "reportCards" && <ReportCardRoom />}
          {activeRoom === "settings" && <SchoolSettingsRoom />}
        </div>
      </main>

    </div>
  );
}