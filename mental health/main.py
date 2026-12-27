from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

model = joblib.load('Mental_health_mode.pkl')
app = FastAPI(title='Student Mental Health API')

app.add_middleware(
    CORSMiddleware,
    allow_origins=['http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:5500'],
    allow_methods=['GET', 'POST'],
    allow_headers=['*'],
)

TOP_COUNTRIES = ['Other', 'India', 'USA', 'Canada', 'Australia',
                 'UK', 'Germany', 'Mexico', 'Turkey', 'France']


class StudentData(BaseModel):
    Age: int = Field(..., ge=10, le=100)
    Gender: Literal['Male', 'Female']
    Academic_Level: Literal['Undergraduate', 'Graduate', 'High School']
    Most_Used_Platform: Literal['Facebook', 'LinkedIn', 'Instagram', 'Snapchat', 'Twitter',
                                'YouTube', 'TikTok', 'LINE', 'KakaoTalk', 'VKontakte',
                                'WhatsApp', 'WeChat']
    Purpose_Of_Use: Literal['Networking', 'Education', 'Entertainment', 'News']
    Avg_Daily_Usage_Hours: float = Field(..., ge=0, le=24)
    Daily_Unlocks: int = Field(..., ge=0)
    Study_Hours: float = Field(..., ge=0, le=24)
    Physical_Activity_Hours: float = Field(..., ge=0, le=24)
    Sleep_Hours_Per_Night: float = Field(..., ge=0, le=24)
    Stress_Level: Literal['Low', 'Medium', 'High', 'Very High']
    grouped_country: str


@app.get('/')
def greet():
    return {'message': 'Sahid Akhtar'}


@app.post('/predict')
def predict(data: StudentData):
    row = data.model_dump()
    if row['grouped_country'] not in TOP_COUNTRIES:
        row['grouped_country'] = 'Other'
    prediction = model.predict(pd.DataFrame([row]))[0]
    return {'Mental_Health_Score': round(float(prediction), 2)}
