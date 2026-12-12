import { Firestore } from "firebase/firestore"
import { useEffect, useState } from "react"
import {
  query,
  collection,
  where,
  onSnapshot,
} from "@firebase/firestore"

import {
  enrollStudent,
  unenrollFromSession,
} from "../../services"

import SessionCardStudent from "./SessionCardStudent"
import { Enrollment, Session, UpsignUser } from "~/types"

type SessionSelectorProps = {
  db: Firestore,
  selectedDate: Date,
  userDoc: UpsignUser,
  hour: number,
  sessionTime?: string | null,
  sessionTitle?: string | null,
  signupAllowed: boolean,
  schoolId: string,
  userEnrollments: Enrollment[],
}

const SessionSelector = ({
  db,
  selectedDate,
  userDoc,
  hour,
  sessionTime,
  sessionTitle,
  signupAllowed,
  schoolId,
  userEnrollments
}: SessionSelectorProps) => {

  const [hourSessions, setHourSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [locked, setLocked] = useState<boolean>(false);
  const [isEnabled, setIsEnabled] = useState<boolean>(true);
  const [showAll, setShowAll] = useState<boolean>(false);

  // Get & subscribe to sessions for the hour
  useEffect(() => {
    const sessionQuery = query(
      collection(
        db,
        "schools",
        schoolId,
        "sessions",
        String(selectedDate.getFullYear()),
        String(selectedDate.toDateString())),
      where("session", "==", hour));

    const unsubscribe = onSnapshot(sessionQuery, querySnapshot => {
      let allSessions: Session[] = [];
      let _locked = false;

      querySnapshot.forEach((d) => {
        if (d.data().title) {
          for (const e of userEnrollments) {
            if (String(e.session_id) === String(d.id) && e.locked) {
              setLocked(true);
              _locked = true;
              allSessions = [{ id: d.id, ...d.data() } as Session];
              break;
            }
          }

          if (!_locked) {
            setLocked(false);
            allSessions.push({
              id: d.id,
              ...d.data()
            } as Session);
          }

        }
      })

      allSessions.sort((a, b) => ((a.title ?? "") > (b.title ?? "") ? 1 : -1));
      setHourSessions([...allSessions]);
      setLoading(false);
    })

    return () => unsubscribe();
  }, [db, selectedDate, userEnrollments]);
  console.log("hour sessions:", hourSessions)


  const handleClickSession = (session: Session, enrolled: boolean) => {
    if (!userDoc.uid) { return }

    const isFull = session.number_enrolled >= session.capacity;

    if (signupAllowed && !locked && (!isFull || enrolled)) {
      setIsEnabled(false)

      if (enrolled) {
        if (!session.id) {
          setIsEnabled(true);
          return
        }

        unenrollFromSession(db, selectedDate, userDoc.uid, session.id).then(() => {
          setIsEnabled(true);
        }).catch(() => setIsEnabled(true));
      } else if ((session.number_enrolled ?? 0) < Number(session.capacity)) {
        enrollStudent(db, selectedDate, session, userDoc, userDoc).then(() => {
          setIsEnabled(true);
        }).catch(() => setIsEnabled(true));
      } else {
        setIsEnabled(true);
      }
    }
  }


  if (loading) {
    return (
      <div className="session-selector-container row">
        <h4 className="session-header">Session {hour}
          <span className="session-time"> {sessionTime ? `(${sessionTime})` : ''}</span>
        </h4>
        <hr />
        <div>Loading...</div>
      </div>
    )
  }

  const isEnrolled = hourSessions.some(s => userEnrollments.some(e => e.session_id === s.id))
  return (
    <div>

      <div className="prose sticky top-0 z-10 bg-base-200 px-2 mx-[-0.5rem]">
        <h2 className="mt-2 pt-2 mb-2 flex flex-row gap-2">
          {sessionTitle ?? `Session ${hour}`}
          <span className="font-light opacity-80">
            {sessionTime ?? ''}
          </span>
          {(signupAllowed && !locked && isEnrolled) && <button
            className="btn btn-ghost btn-sm"
            onClick={() => setShowAll(s => !s)}
          >{showAll ? "Hide All" : "Show All"}</button>}
        </h2>
        <hr className="mb-4" />
      </div>

      <div className="cards-container">
        {hourSessions.map(session => <SessionCardStudent
          handleClick={handleClickSession}
          isEnabled={isEnabled}
          key={`session-card-${session.id}`}
          session={session}
          userDoc={userDoc}
          userEnrollments={userEnrollments}
          hideUnenrolled={
            !signupAllowed ||
            locked ||
            (isEnrolled && !showAll)
          }
          locked={locked}
        />)}
      </div>
    </div>
  )
}

export default SessionSelector

