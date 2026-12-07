import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { formatInr } from '../components/SharedWidgets';
import { useSiteData } from '../context/SiteDataContext';

export function BookingCheckoutPage() {
  const [searchParams] = useSearchParams();
  const { attribution, trackEvent, openEnquiryModal } = useSiteData();

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const twoNights = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  const [destination, setDestination] = useState(searchParams.get('destination') || '');
  const [hotelId, setHotelId] = useState(searchParams.get('hotelId') || '');
  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || tomorrow);
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || twoNights);
  const [adults, setAdults] = useState(Number(searchParams.get('adults')) || 2);
  const [children, setChildren] = useState(Number(searchParams.get('children')) || 0);
  const [rooms, setRooms] = useState(Number(searchParams.get('rooms')) || 1);
  const [mealPlan, setMealPlan] = useState('CP');

  const [searchData, setSearchData] = useState<any>(null);
  const [searching, setSearching] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Selected room & checkout steps
  const [selectedHotel, setSelectedHotel] = useState<any>(null);
  const [selectedRoom, setSelectedRoom] = useState<any>(null);
  const [promoCode, setPromoCode] = useState(searchParams.get('promo') || '');
  const [serverQuote, setServerQuote] = useState<any>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Guest info
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestCity, setGuestCity] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  // Initiated booking & payment state
  const [initiated, setInitiated] = useState<any>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<any>(null);
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const runSearch = async () => {
    setSearching(true);
    setSearchError(null);
    try {
      const qs = new URLSearchParams({
        checkIn,
        checkOut,
        adults: String(adults),
        children: String(children),
        rooms: String(rooms),
        mealPlan,
      });
      if (hotelId) qs.set('hotelId', hotelId);
      else if (destination.trim()) qs.set('destination', destination.trim());

      const resp = await fetch(`/api/v1/booking/search?${qs.toString()}`);
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        throw new Error(json.error || 'Unable to search rooms.');
      }
      setSearchData(json.data);

      const preselectedRoomId = searchParams.get('roomId');
      if (preselectedRoomId && !selectedRoom) {
        for (const group of json.data.results || []) {
          const match = group.availableRooms.find((r: any) => r.id === preselectedRoomId);
          if (match) {
            handleSelectRoom(group.hotel, match);
            break;
          }
        }
      }
    } catch (err: any) {
      setSearchError(err.message || 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    runSearch();
  }, []);

  const fetchServerQuote = async (hotelObj: any, roomObj: any, code: string) => {
    setQuoteError(null);
    try {
      const resp = await fetch('/api/v1/booking/price-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hotelId: hotelObj.id,
          roomId: roomObj.id,
          checkIn,
          checkOut,
          adults,
          children,
          roomCount: rooms,
          mealPlan,
          promoCode: code || null,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        setQuoteError(json.error || 'Could not apply promotional code.');
        return;
      }
      setServerQuote(json.data);
    } catch {
      setQuoteError('Could not retrieve price summary.');
    }
  };

  const handleSelectRoom = (hotelObj: any, roomObj: any) => {
    setSelectedHotel(hotelObj);
    setSelectedRoom(roomObj);
    setInitiated(null);
    setCheckoutError(null);
    trackEvent('booking_initiation', {
      hotel_id: hotelObj.id,
      room_id: roomObj.id,
      rooms,
    });
    fetchServerQuote(hotelObj, roomObj, promoCode);
  };

  const handleInitiateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHotel || !selectedRoom) return;
    setProcessing(true);
    setCheckoutError(null);

    try {
      trackEvent('guest_info_submission', { hotel_id: selectedHotel.id, room_id: selectedRoom.id });

      const resp = await fetch('/api/v1/booking/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hotelId: selectedHotel.id,
          roomId: selectedRoom.id,
          checkIn,
          checkOut,
          adults,
          children,
          roomCount: rooms,
          mealPlan,
          ratePlan: 'STANDARD',
          promoCode: serverQuote?.appliedOffer?.promoCode || null,
          guestName,
          guestEmail,
          guestPhone,
          guestCity,
          specialRequests,
          bookingSource: attribution.utmSource ? 'GOOGLE_ADS' : 'WEBSITE',
          utmSource: attribution.utmSource || null,
          utmMedium: attribution.utmMedium || null,
          utmCampaign: attribution.utmCampaign || null,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        throw new Error(json.error || 'Could not initiate reservation.');
      }

      setInitiated(json.data);
      trackEvent('payment_initiation', {
        booking_reference: json.data.booking.bookingReference,
        value: json.data.booking.totalAmount,
        currency: 'INR',
      });
    } catch (err: any) {
      setCheckoutError(err.message || 'Reservation initiation failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSandboxPayment = async (outcome: 'success' | 'failed') => {
    if (!initiated) return;
    setProcessing(true);
    setCheckoutError(null);

    try {
      const resp = await fetch('/api/v1/booking/sandbox-authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingReference: initiated.booking.bookingReference,
          gatewayOrderId: initiated.paymentOrder.gatewayOrderId,
          outcome,
        }),
      });
      const json = await resp.json();
      if (outcome === 'failed' || !json.success) {
        setInitiated(null);
        setSelectedRoom(null);
        setCheckoutError(
          'Payment declined. Your held inventory has been released automatically—you may select a room to try again.'
        );
        await runSearch();
        return;
      }

      setConfirmedBooking(json.data);
      trackEvent('confirmed_booking', {
        transaction_id: json.data.bookingReference,
        value: json.data.totalAmount,
        currency: 'INR',
      });
    } catch {
      setCheckoutError('Payment verification failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      {/* Controlled Development Inventory Mode Banner (Section 10 requirement) */}
      {searchData && !searchData.isLivePmsConnected && (
        <div
          style={{
            background: '#ECE6DA',
            borderBottom: '1px solid #DAD3C4',
            padding: '10px 24px',
            textAlign: 'center',
            fontSize: '12px',
            color: '#4A4B44',
          }}
        >
          <strong>Controlled Development Booking Mode:</strong> Room availability and tariffs shown below use internal database inventory prior to live external PMS &amp; merchant gateway connection.
        </div>
      )}

      <section className="container-terraa" style={{ paddingTop: '48px', paddingBottom: '80px' }}>
        {confirmedBooking ? (
          /* STEP 4: BOOKING CONFIRMATION */
          <div className="card-terraa" style={{ maxWidth: '780px', margin: '0 auto', padding: '48px' }}>
            <p className="lbl" style={{ color: '#203B2A' }}>RESERVATION CONFIRMED · PAYMENT VERIFIED</p>
            <h1 className="serif" style={{ margin: '0 0 12px', fontSize: '46px' }}>
              We Look Forward to Welcoming You
            </h1>
            <p style={{ margin: '0 0 28px', fontSize: '15px', color: '#4A4B44' }}>
              Booking Reference: <strong style={{ color: '#172A20', fontSize: '17px' }}>{confirmedBooking.bookingReference}</strong>
            </p>

            <div
              style={{
                background: '#F4F0E8',
                padding: '28px',
                border: '1px solid #E2DBCD',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '18px',
                marginBottom: '28px',
                fontSize: '14px',
              }}
            >
              <div>
                <span className="lbl" style={{ display: 'block', marginBottom: '4px' }}>PROPERTY</span>
                <strong>{confirmedBooking.hotel?.name}</strong>
                <div>{confirmedBooking.hotel?.city}, {confirmedBooking.hotel?.state}</div>
              </div>
              <div>
                <span className="lbl" style={{ display: 'block', marginBottom: '4px' }}>ACCOMMODATION</span>
                <strong>{confirmedBooking.room?.name}</strong>
                <div>{confirmedBooking.roomCount} Room(s) · {confirmedBooking.mealPlan} Plan</div>
              </div>
              <div>
                <span className="lbl" style={{ display: 'block', marginBottom: '4px' }}>STAY DATES</span>
                <strong>
                  {String(confirmedBooking.checkIn).slice(0, 10)} → {String(confirmedBooking.checkOut).slice(0, 10)}
                </strong>
                <div>{confirmedBooking.nights} Night(s) · {confirmedBooking.adults} Adults</div>
              </div>
              <div>
                <span className="lbl" style={{ display: 'block', marginBottom: '4px' }}>GUEST &amp; AMOUNT PAID</span>
                <strong>{confirmedBooking.guestName}</strong>
                <div>{formatInr(confirmedBooking.totalAmount)} ({confirmedBooking.paymentStatus})</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <Link to="/manage-booking" className="btn-primary">
                Manage Reservation
              </Link>
              <Link to="/" className="btn-outline">
                Return to Homepage
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div style={{ marginBottom: '32px' }}>
              <p className="lbl">DIRECT RESERVATIONS</p>
              <h1 className="serif" style={{ margin: '0 0 18px', fontSize: '50px' }}>
                Search Rooms &amp; Tariffs
              </h1>

              {/* Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSelectedRoom(null);
                  setInitiated(null);
                  runSearch();
                }}
                className="card-terraa"
                style={{
                  padding: '22px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: '14px',
                  alignItems: 'end',
                }}
              >
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Destination / Hotel</label>
                  <input
                    className="input-terraa"
                    value={destination}
                    onChange={(e) => {
                      setDestination(e.target.value);
                      setHotelId('');
                    }}
                    placeholder="All Terraa Properties"
                  />
                </div>
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Check-In</label>
                  <input type="date" className="input-terraa" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
                </div>
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Check-Out</label>
                  <input type="date" className="input-terraa" min={checkIn} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
                </div>
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Meal Plan</label>
                  <select className="input-terraa" value={mealPlan} onChange={(e) => setMealPlan(e.target.value)}>
                    <option value="CP">Breakfast (CP)</option>
                    <option value="MAP">Half Board (MAP)</option>
                    <option value="AP">All Meals (AP)</option>
                    <option value="EP">Room Only (EP)</option>
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div>
                    <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Adults</label>
                    <input type="number" min={1} max={16} className="input-terraa" value={adults} onChange={(e) => setAdults(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Rooms</label>
                    <input type="number" min={1} max={8} className="input-terraa" value={rooms} onChange={(e) => setRooms(Number(e.target.value))} />
                  </div>
                </div>
                <button type="submit" className="btn-primary" style={{ minHeight: '45px' }}>
                  Update Search
                </button>
              </form>
            </div>

            {checkoutError && (
              <div className="card-terraa" style={{ padding: '18px 24px', marginBottom: '24px', borderLeft: '4px solid #9E2A2B', color: '#9E2A2B', fontWeight: 600 }}>
                {checkoutError}
              </div>
            )}

            {selectedRoom && selectedHotel ? (
              /* STEP 2 & 3: GUEST INFORMATION, PRICE SUMMARY & PAYMENT */
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '32px', alignItems: 'start' }}>
                <div className="card-terraa" style={{ padding: '36px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRoom(null);
                      setInitiated(null);
                    }}
                    style={{ background: 'none', border: 0, color: '#203B2A', fontWeight: 700, cursor: 'pointer', padding: 0, marginBottom: '18px' }}
                  >
                    ← Change Room Selection
                  </button>

                  {!initiated ? (
                    <form onSubmit={handleInitiateBooking} style={{ display: 'grid', gap: '16px' }}>
                      <p className="lbl">STEP 2 OF 3 · GUEST INFORMATION</p>
                      <h2 className="serif" style={{ margin: '0 0 8px', fontSize: '34px' }}>
                        Primary Guest Details
                      </h2>

                      <div>
                        <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Full Name *</label>
                        <input required className="input-terraa" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="As on government ID" />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Email Address *</label>
                          <input type="email" required className="input-terraa" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="Confirmation sent here" />
                        </div>
                        <div>
                          <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Mobile Phone *</label>
                          <input required className="input-terraa" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="+91 98XXX XXXXX" />
                        </div>
                      </div>
                      <div>
                        <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>City of Residence</label>
                        <input className="input-terraa" value={guestCity} onChange={(e) => setGuestCity(e.target.value)} placeholder="e.g. Mumbai" />
                      </div>
                      <div>
                        <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Special Requests</label>
                        <textarea rows={3} className="input-terraa" value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} placeholder="Airport transfer, dietary notes, arrival time..." />
                      </div>

                      <button type="submit" disabled={processing} className="btn-primary" style={{ marginTop: '8px' }}>
                        {processing ? 'Locking Room Inventory...' : 'Proceed to Payment'}
                      </button>
                    </form>
                  ) : (
                    /* STEP 3: SERVER-VERIFIED PAYMENT */
                    <div>
                      <p className="lbl">STEP 3 OF 3 · PAYMENT VERIFICATION</p>
                      <h2 className="serif" style={{ margin: '0 0 10px', fontSize: '34px' }}>
                        Complete Your Reservation
                      </h2>
                      <p style={{ margin: '0 0 20px', fontSize: '14px', color: '#4A4B44', lineHeight: 1.6 }}>
                        Reference <strong>{initiated.booking.bookingReference}</strong> is held for 20 minutes while payment is verified server-side.
                      </p>

                      {initiated.paymentOrder.isSandbox ? (
                        <div style={{ background: '#F4F0E8', border: '1px solid #DAD3C4', padding: '24px' }}>
                          <p className="lbl">DEVELOPMENT SANDBOX GATEWAY</p>
                          <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#4A4B44', lineHeight: 1.6 }}>
                            Order ID: <code>{initiated.paymentOrder.gatewayOrderId}</code>. Select an outcome below to test cryptographic HMAC-SHA256 server verification or inventory rollback:
                          </p>
                          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => handleSandboxPayment('success')}
                              className="btn-primary"
                            >
                              {processing ? 'Verifying Signature...' : `Authorize ${formatInr(initiated.booking.totalAmount)}`}
                            </button>
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => handleSandboxPayment('failed')}
                              className="btn-outline"
                            >
                              Simulate Failed Payment
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p style={{ fontSize: '14px' }}>
                          Gateway Order Ready: <strong>{initiated.paymentOrder.gatewayOrderId}</strong>
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Authoritative Server Price Summary */}
                <aside className="card-terraa" style={{ padding: '32px' }}>
                  <p className="lbl">STAY &amp; TARIFF SUMMARY</p>
                  <h3 className="serif" style={{ margin: '0 0 6px', fontSize: '28px' }}>{selectedHotel.name}</h3>
                  <p style={{ margin: '0 0 18px', fontSize: '14px', color: '#4A4B44' }}>
                    {selectedRoom.name} · {rooms} Room(s) · {mealPlan} Plan<br />
                    {checkIn} to {checkOut} ({serverQuote?.nights || searchData?.nights || 1} Night(s))
                  </p>

                  {!initiated && (
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
                      <input
                        className="input-terraa"
                        placeholder="Promo code (e.g. TERRAA20)"
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      />
                      <button
                        type="button"
                        onClick={() => fetchServerQuote(selectedHotel, selectedRoom, promoCode)}
                        className="btn-outline"
                        style={{ padding: '10px 16px' }}
                      >
                        Apply
                      </button>
                    </div>
                  )}
                  {quoteError && <p style={{ margin: '0 0 14px', fontSize: '12px', color: '#9E2A2B' }}>{quoteError}</p>}
                  {serverQuote?.appliedOffer && (
                    <p style={{ margin: '0 0 14px', fontSize: '12px', color: '#203B2A', fontWeight: 700 }}>
                      ✓ Applied: {serverQuote.appliedOffer.title}
                    </p>
                  )}

                  {serverQuote && (
                    <div style={{ borderTop: '1px solid #E6E0D4', paddingTop: '16px', display: 'grid', gap: '10px', fontSize: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Room Tariff ({serverQuote.nights} nights × {serverQuote.roomCount} room)</span>
                        <strong>{formatInr(serverQuote.subtotal)}</strong>
                      </div>
                      {serverQuote.discount > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#203B2A' }}>
                          <span>Offer Savings</span>
                          <strong>− {formatInr(serverQuote.discount)}</strong>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>GST &amp; Luxury Taxes</span>
                        <span>{formatInr(serverQuote.taxes)}</span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          borderTop: '1px solid #DAD3C4',
                          paddingTop: '12px',
                          fontSize: '18px',
                        }}
                      >
                        <strong>Total Payable</strong>
                        <strong style={{ color: '#172A20' }}>{formatInr(serverQuote.totalAmount)}</strong>
                      </div>
                      <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#6B6B63', lineHeight: 1.5 }}>
                        <strong>Cancellation Policy:</strong> {serverQuote.cancellationPolicy}
                      </p>
                    </div>
                  )}
                </aside>
              </div>
            ) : searching ? (
              <div className="card-terraa" style={{ padding: '64px', textAlign: 'center' }}>
                <p className="serif" style={{ fontSize: '30px', margin: 0 }}>Checking room inventory...</p>
              </div>
            ) : searchError ? (
              <div className="card-terraa" style={{ padding: '48px', textAlign: 'center', color: '#9E2A2B' }}>
                <p>{searchError}</p>
              </div>
            ) : (searchData?.results || []).length === 0 ? (
              <div className="card-terraa" style={{ padding: '56px', textAlign: 'center' }}>
                <h2 className="serif" style={{ margin: '0 0 12px', fontSize: '34px' }}>
                  No Online Inventory Available for Selected Dates
                </h2>
                <p style={{ margin: '0 0 24px', color: '#4A4B44' }}>
                  Try adjusting your dates or speak directly with our reservations desk for waitlist &amp; suite options.
                </p>
                <button
                  type="button"
                  onClick={() => openEnquiryModal({ source: 'HOMEPAGE' })}
                  className="btn-primary"
                >
                  Submit Stay Enquiry
                </button>
              </div>
            ) : (
              /* STEP 1 RESULTS: AVAILABLE HOTELS & ROOMS */
              <div style={{ display: 'grid', gap: '36px' }}>
                {searchData.results.map((group: any) => (
                  <div key={group.hotel.id} className="card-terraa" style={{ padding: '32px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '12px', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid #E6E0D4' }}>
                      <div>
                        <p className="lbl" style={{ marginBottom: '4px' }}>
                          {group.hotel.category} · {group.hotel.city}, {group.hotel.state}
                        </p>
                        <h2 className="serif" style={{ margin: 0, fontSize: '36px' }}>
                          <Link to={`/hotels/${group.hotel.slug}`} style={{ textDecoration: 'none', color: '#24251F' }}>
                            {group.hotel.name}
                          </Link>
                        </h2>
                      </div>
                      <span style={{ fontSize: '13px', color: '#6B6B63' }}>
                        Check-in {group.hotel.checkInTime} · Check-out {group.hotel.checkOutTime}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gap: '20px' }}>
                      {group.availableRooms.map((rm: any) => (
                        <div
                          key={rm.id}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                            gap: '24px',
                            padding: '20px',
                            background: '#F4F0E8',
                            border: '1px solid #E2DBCD',
                            alignItems: 'center',
                          }}
                        >
                          <div style={{ height: '180px', overflow: 'hidden' }}>
                            <img
                              className="img"
                              src={rm.images?.[0]?.imageUrl || group.hotel.heroImage}
                              alt={rm.name}
                            />
                          </div>
                          <div>
                            <h3 className="serif" style={{ margin: '0 0 6px', fontSize: '28px' }}>{rm.name}</h3>
                            <p style={{ margin: '0 0 8px', fontSize: '13px', color: '#6B6B63' }}>
                              {rm.roomSize} · {rm.bedType} · Max {rm.maxOccupancy} guests · {rm.availableUnits} left
                            </p>
                            <p style={{ margin: '0 0 10px', fontSize: '13px', color: '#4A4B44', lineHeight: 1.55 }}>
                              {rm.description}
                            </p>
                            <p style={{ margin: 0, fontSize: '12px', color: '#6B6B63' }}>
                              {rm.cancellationPolicy}
                            </p>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: '12px', color: '#6B6B63', display: 'block' }}>
                              {searchData.nights} night(s), {rooms} room(s) ({mealPlan})
                            </span>
                            <strong style={{ fontSize: '24px', color: '#172A20', display: 'block' }}>
                              {formatInr(rm.subtotalForStay)}
                            </strong>
                            <span style={{ fontSize: '12px', color: '#6B6B63', display: 'block', marginBottom: '14px' }}>
                              + {formatInr(rm.taxesForStay)} GST
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSelectRoom(group.hotel, rm)}
                              className="btn-primary"
                            >
                              Select Room
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <SiteFooter showNewsletter={false} />
    </div>
  );
}

// ============================================================================
// MANAGE BOOKING (/manage-booking)
// ============================================================================
export function ManageBookingPage() {
  const [bookingReference, setBookingReference] = useState('');
  const [email, setEmail] = useState('');
  const [booking, setBooking] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setCancelMsg(null);
    try {
      const resp = await fetch('/api/v1/booking/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingReference, email }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        throw new Error(json.error || 'Reservation not found.');
      }
      setBooking(json.data);
    } catch (err: any) {
      setBooking(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const requestCancellation = async () => {
    if (!booking) return;
    const resp = await fetch('/api/v1/booking/cancel-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookingReference: booking.bookingReference,
        email: booking.guestEmail,
        reason: 'Guest submitted cancellation request via Manage Booking portal',
      }),
    });
    const json = await resp.json();
    if (resp.ok && json.success) {
      setBooking({ ...booking, bookingStatus: json.data.bookingStatus });
      setCancelMsg('Your cancellation request has been logged for priority processing.');
    }
  };

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ maxWidth: '760px', paddingTop: '64px', paddingBottom: '84px' }}>
        <p className="lbl">GUEST RESERVATION PORTAL</p>
        <h1 className="serif" style={{ margin: '0 0 12px', fontSize: '50px' }}>Manage Your Booking</h1>
        <p style={{ margin: '0 0 32px', fontSize: '15px', color: '#4A4B44' }}>
          Enter your Terraa booking reference and registered email address to view your itinerary or request changes.
        </p>

        <form onSubmit={handleLookup} className="card-terraa" style={{ padding: '32px', display: 'grid', gap: '16px', marginBottom: '28px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
            <div>
              <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Booking Reference *</label>
              <input
                required
                className="input-terraa"
                placeholder="TR-BK-2026-XXXXXX"
                value={bookingReference}
                onChange={(e) => setBookingReference(e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Guest Email *</label>
              <input
                type="email"
                required
                className="input-terraa"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          {error && <p style={{ margin: 0, color: '#9E2A2B', fontSize: '13px' }}>{error}</p>}
          <button type="submit" disabled={loading} className="btn-primary" style={{ justifySelf: 'start' }}>
            {loading ? 'Searching...' : 'Retrieve Reservation'}
          </button>
        </form>

        {booking && (
          <div className="card-terraa" style={{ padding: '36px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
              <div>
                <p className="lbl">{booking.bookingReference}</p>
                <h2 className="serif" style={{ margin: 0, fontSize: '34px' }}>{booking.hotel?.name}</h2>
              </div>
              <span
                style={{
                  alignSelf: 'flex-start',
                  background: '#203B2A',
                  color: '#F4F0E8',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {booking.bookingStatus} · {booking.paymentStatus}
              </span>
            </div>

            <div style={{ display: 'grid', gap: '10px', fontSize: '14px', color: '#4A4B44', marginBottom: '24px' }}>
              <p style={{ margin: 0 }}><strong>Suite:</strong> {booking.room?.name} ({booking.roomCount} room, {booking.mealPlan})</p>
              <p style={{ margin: 0 }}><strong>Dates:</strong> {String(booking.checkIn).slice(0, 10)} to {String(booking.checkOut).slice(0, 10)} ({booking.nights} nights)</p>
              <p style={{ margin: 0 }}><strong>Total Amount:</strong> {formatInr(booking.totalAmount)}</p>
              <p style={{ margin: 0 }}><strong>Property Desk:</strong> {booking.hotel?.phone} · {booking.hotel?.email}</p>
            </div>

            {cancelMsg && <p style={{ color: '#203B2A', fontWeight: 700, fontSize: '13px' }}>{cancelMsg}</p>}

            {['CONFIRMED', 'PENDING_PAYMENT'].includes(booking.bookingStatus) && (
              <button type="button" onClick={requestCancellation} className="btn-outline">
                Request Cancellation
              </button>
            )}
          </div>
        )}
      </section>
      <SiteFooter showNewsletter={false} />
    </div>
  );
}
