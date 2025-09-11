import { configureStore, combineReducers } from '@reduxjs/toolkit';
import userReducer from './slices/userSlice';
import dashboardReducer from './slices/dashboardSlice';
import billReducer from './slices/billSlice'; 
import storage from 'redux-persist/lib/storage';
import { persistReducer, persistStore } from 'redux-persist';

// 🔒 Redux Persist Config
const persistConfig = {
  key: 'root',
  storage,
  whitelist: ['user', 'bill'], // ✅ Persist user and bill 
};

// 🔗 Combine all reducers
const rootReducer = combineReducers({
  user: userReducer,
  dashboard: dashboardReducer,
  bill: billReducer, 
});

// 🔁 Persisted Reducer
const persistedReducer = persistReducer(persistConfig, rootReducer);

// 🏗️ Configure Store
export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false, // ✅ Required for redux-persist
    }),
});

// 🔃 Create Persistor
export const persistor = persistStore(store);
