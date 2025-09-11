

import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  customer: { name: '', phone: '' },
  items: [],
  mode: null, 
  paymentMode: 'Cash',
  pdfURL: null
};

const billSlice = createSlice({
  name: 'bill',
  initialState,
  reducers: {
    setCustomer: (state, action) => {
      state.customer = { ...state.customer, ...action.payload };
    },
    addItem: (state, action) => {
      const existing = state.items.find(i => i.barcode === action.payload.barcode);
      if (existing) {
        existing.qty += 1;
      } else {
        state.items.push(action.payload);
      }
    },
    removeItem: (state, action) => {
      state.items = state.items.filter(i => i.barcode !== action.payload);
    },
    clearBill: (state) => {
      state.customer = { name: '', phone: '' };
      state.items = [];
      state.mode = null;
      state.paymentMode = 'Cash';
      state.pdfURL = null;
    },
    setMode: (state, action) => {
      state.mode = action.payload;
      if (action.payload === 'return') {
        state.paymentMode = 'Cash'; 
      }
    },
    setPaymentMode: (state, action) => {
      state.paymentMode = action.payload;
    },
    setPdfURL: (state, action) => {
      state.pdfURL = action.payload;
    }
  }
});

export const {
  setCustomer,
  addItem,
  removeItem,
  clearBill,
  setMode,
  setPaymentMode,
  setPdfURL
} = billSlice.actions;

export default billSlice.reducer;
