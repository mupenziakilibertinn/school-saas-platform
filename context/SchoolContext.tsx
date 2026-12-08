"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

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
  schoolId: string;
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

function getDefaultStudents(slug: string): Student[] {
  const prefix = (slug || "NGS").toUpperCase();
  return [
    {
      id: "1",
      regNumber: `${prefix}-2026-001`,
      name: "MUGISHA Keza Brine",
      classStream: "P1 A",
      gender: "Female",
    },
    {
      id: "2",
      regNumber: `${prefix}-2026-002`,
      name: "KWIZERA Patrick",
      classStream: "P1 A",
      gender: "Male",
    },
  ];
}

function getDefaultTeachers(slug: string): Teacher[] {
  const domainSlug = slug || "ngs";
  return [
    {
      id: "1",
      name: "Jean Bosco",
      email: `bosco@${domainSlug}.rw`,
      phone: "+250788000000",
      gender: "Male",
      classStream: "P1 A",
      subject: "Mathematics",
    },
  ];
}

function getDefaultTimetable(): TimetableSlot[] {
  return [
    {
      id: "1",
      day: "Monday",
      time: "08:00 - 08:40",
      subject: "Mathematics",
      teacher: "Jean Bosco",
      room: "Room 101",
      classStream: "P1 A",
    },
  ];
}

function getNextRegNumber(slug: string, existingStudents: Student[]): string {
  const prefix = `${(slug || "NGS").toUpperCase()}-2026-`;
  let maxSeq = existingStudents.length;

  for (const st of existingStudents) {
    const match = String(st.regNumber || "").match(/(\d+)$/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}

export function SchoolProvider({ children }: { children: React.ReactNode }) {
  // Extract schoolId dynamically from the URL path (e.g. /ngs/dashboard -> "ngs")
  const [schoolId, setSchoolId] = useState<string>("ngs");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const pathSegments = window.location.pathname.split("/").filter(Boolean);
      if (pathSegments.length > 0) {
        setSchoolId(pathSegments[0].toLowerCase().replace(/\s+/g, ""));
      }
    }
  }, []);

  const studentsKey = `school_students_${schoolId}`;
  const teachersKey = `school_teachers_${schoolId}`;
  const timetableKey = `school_timetable_${schoolId}`;

  const [students, setStudents] = useState<Student[]>(() => {
    if (typeof window === "undefined") return [];
    const saved = localStorage.getItem(studentsKey);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return getDefaultStudents(schoolId);
  });

  const [teachers, setTeachers] = useState<Teacher[]>(() => {
    if (typeof window === "undefined") return [];
    const saved = localStorage.getItem(teachersKey);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return getDefaultTeachers(schoolId);
  });

  const [timetable, setTimetable] = useState<TimetableSlot[]>(() => {
    if (typeof window === "undefined") return [];
    const saved = localStorage.getItem(timetableKey);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return getDefaultTimetable();
  });

  // Sync from localStorage + Firestore whenever schoolId changes
  useEffect(() => {
    if (typeof window === "undefined" || !schoolId) return;

    let initialStudents: Student[] = getDefaultStudents(schoolId);
    let initialTeachers: Teacher[] = getDefaultTeachers(schoolId);
    let initialTimetable: TimetableSlot[] = getDefaultTimetable();

    try {
      const savedStudents = localStorage.getItem(`school_students_${schoolId}`);
      if (savedStudents) initialStudents = JSON.parse(savedStudents);
    } catch {}

    try {
      const savedTeachers = localStorage.getItem(`school_teachers_${schoolId}`);
      if (savedTeachers) initialTeachers = JSON.parse(savedTeachers);
    } catch {}

    try {
      const savedTimetable = localStorage.getItem(`school_timetable_${schoolId}`);
      if (savedTimetable) initialTimetable = JSON.parse(savedTimetable);
    } catch {}

    setStudents(initialStudents);
    setTeachers(initialTeachers);
    setTimetable(initialTimetable);

    const studentsCol = collection(db, "schools", schoolId, "students");
    const teachersCol = collection(db, "schools", schoolId, "teachers");
    const timetableCol = collection(db, "schools", schoolId, "timetable");

    const unsubStudents = onSnapshot(
      studentsCol,
      (snap) => {
        if (snap.empty) {
          if (initialStudents.length > 0) {
            const batch = writeBatch(db);
            for (const item of initialStudents) {
              batch.set(doc(studentsCol, item.id), item, { merge: true });
            }
            batch.commit().catch(() => {});
          }
          return;
        }
        const docs: Student[] = snap.docs.map((d) => ({
          id: d.id,
          regNumber: String(d.data().regNumber || ""),
          name: String(d.data().name || ""),
          classStream: String(d.data().classStream || ""),
          gender: String(d.data().gender || ""),
        }));
        setStudents(docs);
        localStorage.setItem(`school_students_${schoolId}`, JSON.stringify(docs));
      },
      () => {}
    );

    const unsubTeachers = onSnapshot(
      teachersCol,
      (snap) => {
        if (snap.empty) {
          if (initialTeachers.length > 0) {
            const batch = writeBatch(db);
            for (const item of initialTeachers) {
              batch.set(doc(teachersCol, item.id), item, { merge: true });
            }
            batch.commit().catch(() => {});
          }
          return;
        }
        const docs: Teacher[] = snap.docs.map((d) => ({
          id: d.id,
          name: String(d.data().name || ""),
          email: String(d.data().email || ""),
          phone: String(d.data().phone || ""),
          gender: String(d.data().gender || ""),
          classStream: String(d.data().classStream || ""),
          subject: String(d.data().subject || ""),
        }));
        setTeachers(docs);
        localStorage.setItem(`school_teachers_${schoolId}`, JSON.stringify(docs));
      },
      () => {}
    );

    const unsubTimetable = onSnapshot(
      timetableCol,
      (snap) => {
        if (snap.empty) {
          if (initialTimetable.length > 0) {
            const batch = writeBatch(db);
            for (const item of initialTimetable) {
              batch.set(doc(timetableCol, item.id), item, { merge: true });
            }
            batch.commit().catch(() => {});
          }
          return;
        }
        const docs: TimetableSlot[] = snap.docs.map((d) => ({
          id: d.id,
          day: String(d.data().day || ""),
          time: String(d.data().time || ""),
          subject: String(d.data().subject || ""),
          teacher: String(d.data().teacher || ""),
          room: String(d.data().room || ""),
          classStream: String(d.data().classStream || ""),
        }));
        setTimetable(docs);
        localStorage.setItem(
          `school_timetable_${schoolId}`,
          JSON.stringify(docs)
        );
      },
      () => {}
    );

    return () => {
      unsubStudents();
      unsubTeachers();
      unsubTimetable();
    };
  }, [schoolId]);

  useEffect(() => {
    if (typeof window !== "undefined" && schoolId) {
      localStorage.setItem(studentsKey, JSON.stringify(students));
    }
  }, [students, studentsKey, schoolId]);

  useEffect(() => {
    if (typeof window !== "undefined" && schoolId) {
      localStorage.setItem(teachersKey, JSON.stringify(teachers));
    }
  }, [teachers, teachersKey, schoolId]);

  useEffect(() => {
    if (typeof window !== "undefined" && schoolId) {
      localStorage.setItem(timetableKey, JSON.stringify(timetable));
    }
  }, [timetable, timetableKey, schoolId]);

  const academicYear = "2025 - 2026";
  const currentTerm = "Term Two";

  const addStudent = (studentData: Omit<Student, "id" | "regNumber">) => {
    const newId = Date.now().toString();
    const regNumber = getNextRegNumber(schoolId, students);
    const newStudent: Student = { id: newId, regNumber, ...studentData };
    setStudents((prev) => [...prev, newStudent]);
    if (schoolId) {
      setDoc(
        doc(db, "schools", schoolId, "students", newId),
        newStudent,
        { merge: true }
      ).catch(() => {});
    }
  };

  const deleteStudent = (id: string) => {
    setStudents((prev) => prev.filter((s) => s.id !== id));
    if (schoolId) {
      deleteDoc(doc(db, "schools", schoolId, "students", id)).catch(() => {});
    }
  };

  const addTeacher = (teacherData: Omit<Teacher, "id">) => {
    const newId = Date.now().toString();
    const newTeacher: Teacher = { id: newId, ...teacherData };
    setTeachers((prev) => [...prev, newTeacher]);
    if (schoolId) {
      setDoc(
        doc(db, "schools", schoolId, "teachers", newId),
        newTeacher,
        { merge: true }
      ).catch(() => {});
    }
  };

  const deleteTeacher = (id: string) => {
    setTeachers((prev) => prev.filter((t) => t.id !== id));
    if (schoolId) {
      deleteDoc(doc(db, "schools", schoolId, "teachers", id)).catch(() => {});
    }
  };

  const addTimetableSlot = (slotData: Omit<TimetableSlot, "id">) => {
    const newId = Date.now().toString();
    const newSlot: TimetableSlot = { id: newId, ...slotData };
    setTimetable((prev) => [...prev, newSlot]);
    if (schoolId) {
      setDoc(
        doc(db, "schools", schoolId, "timetable", newId),
        newSlot,
        { merge: true }
      ).catch(() => {});
    }
  };

  const deleteTimetableSlot = (id: string) => {
    setTimetable((prev) => prev.filter((t) => t.id !== id));
    if (schoolId) {
      deleteDoc(doc(db, "schools", schoolId, "timetable", id)).catch(() => {});
    }
  };

  return (
    <SchoolContext.Provider
      value={{
        schoolId,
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