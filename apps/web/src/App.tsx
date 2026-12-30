import React from 'react';
import { TeacherPage } from './pages/TeacherPage';
import { StagePage } from './pages/StagePage';
import { StudentPage } from './pages/StudentPage';
import { EnrollPage } from './pages/EnrollPage';

function isTeacherHost(): boolean {
  const host = window.location.hostname;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === 'tauri.localhost'
  );
}

export const App: React.FC = () => {
  const path = window.location.pathname;

  if (path.startsWith('/enroll/')) {
    const classId = path.replace('/enroll/', '').split('/')[0];
    return <EnrollPage classId={classId} />;
  }
  if (path.startsWith('/play')) {
    return <StudentPage />;
  }
  if (!isTeacherHost()) {
    return <StudentPage />;
  }
  if (path.startsWith('/stage')) {
    return <StagePage />;
  }
  return <TeacherPage />;
};

export default App;
