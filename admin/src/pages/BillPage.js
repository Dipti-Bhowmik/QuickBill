
import React, { useEffect, useRef, useState } from 'react';
import axios from '../utils/axiosInstance';
import { useDispatch, useSelector } from 'react-redux';
import {
  addItem,
  clearBill,
  removeItem,
  setCustomer,
  setMode,
  setPaymentMode,
  setPdfURL
} from '../redux/slices/billSlice';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';

const socket_url = process.env.REACT_APP_SOCKET_URL || "ws://localhost:4000";

function BillPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const scannedBarcodes = useRef(new Set());

  const { customer, items, mode, paymentMode, pdfURL } = useSelector(state => state.bill);
  const staffId = useSelector(state => state.user.staffId);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!staffId) return;

    const socket = new WebSocket(`${socket_url}`);
    const scanned = scannedBarcodes.current;
    let isMounted = true;

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'register', staffId, clientType: 'bill' }));
    };

    socket.onmessage = async (event) => {
      if (!isMounted) return;
      const { barcode } = JSON.parse(event.data);
      if (scanned.has(barcode)) return;
      scanned.add(barcode);

      try {
        const { data } = await axios.get(`/products/barcode/${barcode}`);
        const product = data.product;
        const customerFromBill = data.customer;

        const productMode = product.sold ? 'return' : 'sell';
        if (!mode) dispatch(setMode(productMode));

        if (productMode === 'return' && customerFromBill?.name && !customer.name) {
          dispatch(setCustomer({ name: customerFromBill.name, phone: customerFromBill.phone }));
        }

        let finalPrice = product.price;
        const discount = product.discount || '0%';
        if (discount.endsWith('%')) {
          const percent = parseFloat(discount);
          if (!isNaN(percent)) finalPrice -= (finalPrice * percent) / 100;
        }

        const item = {
          barcode,
          name: product.name,
          brand: product.brand,
          category: product.category,
          unit: product.unit,
          imageUrl: product.imageUrl,
          originalPrice: parseFloat(product.price.toFixed(2)),
          discount,
          finalPrice: parseFloat(finalPrice.toFixed(2)),
          qty: 1
        };

        dispatch(addItem(item));
      } catch (err) {
        console.error("Product fetch failed:", err);
        toast.error("Product fetch failed.");
      }
    };

    socket.onerror = (err) => console.error("WebSocket error:", err);
    socket.onclose = () => console.warn("WebSocket closed");

    return () => {
      isMounted = false;
      socket.close();
    };
  }, [staffId, dispatch, mode, customer.name]);

  const calculateTotal = () => items.reduce((sum, i) => sum + i.finalPrice * i.qty, 0);

  const resetState = () => {
    dispatch(clearBill());
    scannedBarcodes.current.clear();
  };

  const saveBill = async () => {
    if (!customer.name || items.length === 0 || !mode || !paymentMode) {
      return toast.error("Customer info, items, or mode missing");
    }

    setSaving(true);
    toast.dismiss();
    toast.info("Saving bill...", { toastId: "saving" });

    const payload = {
      customer,
      staff: staffId,
      paymentMode,
      items: items.map(item => ({ ...item, action: mode })),
      mode
    };

    try {
      if (paymentMode === 'Online') {
        const { data } = await axios.post('/bills/payment/create-order-from-products', payload);
        const options = {
          key: process.env.REACT_APP_RAZORPAY_KEY_ID,
          amount: data.razorpayOrder.amount,
          currency: 'INR',
          name: 'Scanify',
          description: 'Customer Bill Payment',
          order_id: data.razorpayOrder.id,
          handler: async (response) => {
            try {
              const verifyRes = await axios.post('/bills/payment/verify', {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              }, { responseType: 'blob' });

              const blob = new Blob([verifyRes.data], { type: 'application/pdf' });
              const url = URL.createObjectURL(blob);
              dispatch(setPdfURL(url));
              toast.dismiss("saving");
              toast.success("Payment successful, bill generated.");
            } catch (err) {
              toast.dismiss("saving");
              toast.error("Payment verification failed.");
            } finally {
              setSaving(false);
            }
          },
          prefill: { name: customer.name, contact: customer.phone },
          modal: {
            ondismiss: () => {
              setSaving(false);
              toast.dismiss("saving");
              toast.warning("Payment cancelled.");
            }
          },
          theme: { color: '#3399cc' }
        };
        const rzp = new window.Razorpay(options);
        rzp.open();

      } else {
        const res = await axios.post('/bills', payload, { responseType: 'blob' });
        const blob = new Blob([res.data], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        dispatch(setPdfURL(url));
        toast.dismiss("saving");
        toast.success("Bill saved successfully (Cash)");
        setSaving(false);
      }

    } catch (err) {
      console.error(err);
      toast.dismiss("saving");
      toast.error("Failed to save bill.");
      setSaving(false);
    }
  };

  const handlePrint = () => {
    if (!pdfURL) return;
    const win = window.open(pdfURL, '_blank');
    if (!win) {
      toast.error("Pop-up blocked!");
    } else {
      resetState();
    }
  };

  return (
    <div className="container py-4">
      <h2 className="text-center text-primary mb-4">{mode === 'return' ? 'Return Billing' : 'Billing'}</h2>

      <div className="card">
        <div className="card-header d-flex justify-content-between flex-wrap">
          <h5 className="m-0">Customer Info</h5>
          <div className="mt-2">
            <button className="btn btn-sm btn-success mr-2" onClick={() => navigate('/scan')}>
              <i className="fas fa-camera"></i> Scan
            </button>
            <button className="btn btn-sm btn-danger" onClick={resetState}>
              <i className="fas fa-times-circle"></i> Reset
            </button>
          </div>
        </div>

        <div className="card-body">
          <div className="row">
            <div className="col-md-4 mb-3">
              <label>Customer Name</label>
              <input type="text" className="form-control" value={customer.name}
                onChange={(e) => dispatch(setCustomer({ name: e.target.value }))} />
            </div>
            <div className="col-md-4 mb-3">
              <label>Phone Number</label>
              <input type="tel" className="form-control" value={customer.phone}
                onChange={(e) => dispatch(setCustomer({ phone: e.target.value }))} />
            </div>
            <div className="col-md-4 mb-3">
              <label>Payment Mode</label>
              <select className="form-control" value={paymentMode}
                onChange={e => dispatch(setPaymentMode(e.target.value))}
                disabled={mode === 'return'}>
                <option value="Cash">Cash</option>
                <option value="Online">Online</option>
              </select>
            </div>
          </div>

          {items.length > 0 && (
            <>
              <h5 className={`mt-4 text-${mode === 'return' ? 'warning' : 'success'}`}>
                {mode === 'return' ? 'Returning Items' : 'Selling Items'}
              </h5>
              <div className="table-responsive">
                <table className="table table-bordered table-striped">
                  <thead className={`thead-${mode === 'return' ? 'warning' : 'success'}`}>
                    <tr><th>#</th><th>Name</th><th>Qty</th><th>Discount</th><th>Price</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={item.barcode}>
                        <td>{idx + 1}</td><td>{item.name}</td><td>{item.qty}</td>
                        <td>{item.discount}</td>
                        <td>₹{(item.finalPrice * item.qty).toFixed(2)}</td>
                        <td>
                          <button className="btn btn-sm btn-danger"
                            onClick={() => {
                              dispatch(removeItem(item.barcode));
                              scannedBarcodes.current.delete(item.barcode);
                            }}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan="4" className="text-right">Total</td>
                      <td colSpan="2">₹{calculateTotal().toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h4 className="text-right mt-4">Net Total: ₹{calculateTotal().toFixed(2)}</h4>
          <button className="btn btn-primary mt-3"
            onClick={pdfURL ? handlePrint : saveBill}
            disabled={saving}>
            {saving ? 'Saving...' : pdfURL ? '🖨️ Print' : 'Save Bill'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default BillPage;
