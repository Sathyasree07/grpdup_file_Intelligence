import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",

        # Vercel deployment
        "https://grpdupfileintelligence-git-main-sathya-sree.vercel.app",

        # Add your main Vercel production domain
        "https://grpdupfileintelligence.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
