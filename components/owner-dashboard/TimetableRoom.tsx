"use client";

import React, { useState } from "react";
import { useSchool } from "@/context/SchoolContext";

export default function TimetableRoom() {
  const { timetable, addTimetableSlot } = useSchool();
  const [selectedClass, setSelectedClass] = useState("P1 A");
  const [selectedDay, setSelectedDay] = useState("Monday");

  const [timeSlot, setTimeSlot] = useState("");
  const [subject, setSubject] = useState("Mathematics");
  const [teacher, setTeacher] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!timeSlot.trim() || !teacher.trim()) {
      setError("Please fill in time slot and assigned teacher name.");
      return;
    }

    addTimetableSlot({
      day: selectedDay,
      time: timeSlot.trim(),
      subject,
      teacher: teacher.trim(),
      room: "Room 101",
      classStream: selectedClass,
    });

    setSuccess(`Period successfully added to ${selectedClass} (${selectedDay})!`);
    setTimeSlot("");
    setTeacher("");
  };

  const filteredSchedule = timetable.filter(
    (item) => item.classStream === selectedClass && item.day === selectedDay
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#F8FAFC] text-slate-900 p-6 md:p-8 rounded-3xl border border-slate-300/80 flex flex-wrap justify-between items-center gap-4 shadow-xl">
        <div>
          <span className="text-amber-700 font-extrabold text-[10px] uppercase tracking-widest bg-amber-100 px-2.5 py-1 rounded-md border border-amber-300">
            Scheduling Suite
          </span>
          <h2 className="text-xl font-black text-slate-900 mt-2">📅 Class Timetable & Schedule Management</h2>
          <p className="text-xs text-slate-600 mt-1">Configure weekly lesson periods, instructor allocations, and daily breaks.</p>
        </div>
        <div className="flex space-x-3">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 shadow-sm"
          >
            <option value="P1 A">Primary 1 A</option>
            <option value="P2 A">Primary 2 A</option>
            <option value="P6 A">Primary 6 A</option>
            <option value="Baby Class">Baby Class</option>
          </select>
          <button onClick={handlePrint} className="bg-amber-700 hover:bg-amber-800 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow-md">
            🖨️ Print Master Timetable
          </button>
        </div>
      </div>

      <div className="bg-[#F8FAFC] text-slate-900 p-6 md:p-8 rounded-3xl border border-slate-300/80 space-y-4 shadow-xl">
        <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Add Lesson Period</h3>

        {error && <div className="p-3 bg-red-100 border border-red-300 text-red-700 text-xs rounded-xl font-bold">{error}</div>}
        {success && <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs rounded-xl font-bold">{success}</div>}

        <form onSubmit={handleAddSlot} className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <select
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value)}
            className="px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 shadow-sm"
          >
            <option value="Monday">Monday</option>
            <option value="Tuesday">Tuesday</option>
            <option value="Wednesday">Wednesday</option>
            <option value="Thursday">Thursday</option>
            <option value="Friday">Friday</option>
          </select>

          <input
            type="text"
            placeholder="Time (e.g. 08:00 - 08:40)"
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            className="px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 font-mono shadow-sm placeholder:text-slate-400"
          />

          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 shadow-sm"
          >
            <option value="Mathematics">Mathematics</option>
            <option value="English">English</option>
            <option value="Kinyarwanda">Kinyarwanda</option>
            <option value="Science">Science & Tech</option>
            <option value="Social Studies">Social Studies</option>
            <option value="☕ BREAK">☕ BREAK</option>
            <option value="🍲 LUNCH">🍲 LUNCH</option>
          </select>

          <input
            type="text"
            placeholder="Assigned Teacher Name *"
            value={teacher}
            onChange={(e) => setTeacher(e.target.value)}
            className="px-4 py-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 shadow-sm placeholder:text-slate-400 font-medium"
          />

          <button
            type="submit"
            className="bg-amber-700 hover:bg-amber-800 text-white font-extrabold text-xs px-4 py-3 rounded-xl transition shadow-md"
          >
            + Assign Period
          </button>
        </form>
      </div>

      <div className="bg-[#F8FAFC] rounded-3xl border border-slate-300/80 overflow-hidden shadow-xl text-slate-900">
        <div className="bg-slate-200/70 px-6 py-4 border-b border-slate-300 flex justify-between items-center">
          <span className="text-xs font-black text-slate-800">
            Active Schedule for <span className="text-amber-800">{selectedClass}</span> — <span className="text-slate-900">{selectedDay}</span>
          </span>
          <span className="text-[10px] font-mono text-amber-900 bg-amber-100 px-2.5 py-1 rounded-md border border-amber-300 font-bold">{filteredSchedule.length} Periods Configured</span>
        </div>
        <table className="w-full text-left text-sm text-slate-800">
          <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-black border-b border-slate-300">
            <tr>
              <th className="px-6 py-3.5">Time Period</th>
              <th className="px-6 py-3.5">Subject / Activity</th>
              <th className="px-6 py-3.5">Assigned Teacher</th>
              <th className="px-6 py-3.5">Venue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filteredSchedule.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-slate-500 text-xs font-medium">
                  No timetable slots configured for {selectedClass} on {selectedDay}. Use the form above to add periods.
                </td>
              </tr>
            ) : (
              filteredSchedule.map((item) => (
                <tr key={item.id} className={item.subject.includes("BREAK") || item.subject.includes("LUNCH") ? "bg-amber-50 text-amber-900 font-extrabold" : "hover:bg-slate-100 transition"}>
                  <td className="px-6 py-3.5 font-mono text-xs text-amber-800 font-bold">{item.time}</td>
                  <td className="px-6 py-3.5 font-extrabold text-slate-900">{item.subject}</td>
                  <td className="px-6 py-3.5 text-slate-700 font-semibold">{item.teacher}</td>
                  <td className="px-6 py-3.5 text-xs text-slate-500 font-mono font-medium">{item.room}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}