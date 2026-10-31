"use client";

import React, { createContext, useContext, useState } from "react";

export interface Student {
  id: string;
  regNumber: string;
  name: string;
  classStream: string;
  gender: string;
}

export interface Teacher {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender: string;
  classStream: string;
  subject: string;
}

export interface TimetableSlot {
  id: string;
  day: string;
  time: string;
  subject: string;
  teacher: string;
  room: string;
  classStream: string;
}

interface SchoolContextType {
  students: Student[];
  teachers: Teacher[];
  timetable: TimetableSlot[];
  academicYear: string;
  currentTerm: string;
  addStudent: (student: Omit<Student, "id" | "regNumber">) => void;
  deleteStudent: (id: string) => void;
  addTeacher: (teacher: Omit<Teacher, "id">) => void;
  deleteTeacher: (id: string) => void;
  addTimetableSlot: (slot: Omit<TimetableSlot, "id">) => void;
  deleteTimetableSlot: (id: string) => void;
}

const SchoolContext = createContext<SchoolContextType | undefined>(undefined);

export function SchoolProvider({ children }: { children: React.ReactNode }) {
  const [students, setStudents] = useState<Student[]>([
    { id: "1", regNumber: "NGS-2026-001", name: "MUGISHA Keza Brine", classStream: "P1 A", gender: "Female" },
    { id: "2", regNumber: "NGS-2026-002", name: "KWIZERA Patrick", classStream: "P1 A", gender: "Male" },
  ]);

  const [teachers, setTeachers] = useState<Teacher[]>([
    { id: "1", name: "Jean Bosco", email: "bosco@ngs.rw", phone: "+250788000000", gender: "Male", classStream: "P1 A", subject: "Mathematics" },
  ]);

  const [timetable, setTimetable] = useState<TimetableSlot[]>([
    { id: "1", day: "Monday", time: "08:00 - 08:40", subject: "Mathematics", teacher: "Jean Bosco", room: "Room 101", classStream: "P1 A" },
  ]);

  const academicYear = "2025 - 2026";
  const currentTerm = "Term Two";

  const addStudent = (studentData: Omit<Student, "id" | "regNumber">) => {
    const newId = (students.length + 1).toString();
    const regNumber = `NGS-2026-${String(students.length + 1).padStart(3, "0")}`;
    const newStudent: Student = { id: newId, regNumber, ...studentData };
    setStudents([...students, newStudent]);
  };

  const deleteStudent = (id: string) => {
    setStudents(students.filter((s) => s.id !== id));
  };

  const addTeacher = (teacherData: Omit<Teacher, "id">) => {
    const newTeacher: Teacher = { id: Date.now().toString(), ...teacherData };
    setTeachers([...teachers, newTeacher]);
  };

  const deleteTeacher = (id: string) => {
    setTeachers(teachers.filter((t) => t.id !== id));
  };

  const addTimetableSlot = (slotData: Omit<TimetableSlot, "id">) => {
    const newSlot: TimetableSlot = { id: Date.now().toString(), ...slotData };
    setTimetable([...timetable, newSlot]);
  };

  const deleteTimetableSlot = (id: string) => {
    setTimetable(timetable.filter((t) => t.id !== id));
  };

  return (
    <SchoolContext.Provider
      value={{
        students,
        teachers,
        timetable,
        academicYear,
        currentTerm,
        addStudent,
        deleteStudent,
        addTeacher,
        deleteTeacher,
        addTimetableSlot,
        deleteTimetableSlot,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
}

export function useSchool() {
  const context = useContext(SchoolContext);
  if (!context) {
    throw new Error("useSchool must be used within a SchoolProvider");
  }
  return context;
}