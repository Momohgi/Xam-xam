import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initPWARegistration } from './pwaRegister';

initPWARegistration();

createRoot(document.getElementById('root')!).render(<App />);
