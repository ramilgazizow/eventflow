import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
import './planner.css';
import './design-options.css';
import './day-timeline.css';
class ErrorBoundary extends React.Component<{children:React.ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true}}render(){return this.state.failed?<main className="fatal"><h1>Не удалось открыть календарь</h1><p>Обновите страницу. Ваши сохранённые планы останутся на месте.</p><button onClick={()=>location.reload()}>Обновить</button></main>:this.props.children}}
createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary><App/></ErrorBoundary></React.StrictMode>);
