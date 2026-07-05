import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, CalendarRange, BedDouble, Utensils, BellRing, MessageSquare, 
  Plus, Check, X, ShieldAlert, LogOut, Loader2, Sparkles, User, Download, Send, CreditCard 
} from 'lucide-react';
import { io } from 'socket.io-client';

let socket;

export default function App() {
  const [user, setUser] = useState(null); // { name, role, resortId, resortName }
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // Dashboard & Booking States
  const [bookings, setBookings] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [roomServiceOrders, setRoomServiceOrders] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [stats, setStats] = useState({ checkIns: 0, checkOuts: 0, occupancy: 0, revenue: 0 });
  const [kitchenCounts, setKitchenCounts] = useState({ veg: 0, nonVeg: 0 });
  
  // Modals & Panels
  const [selectedBooking, setSelectedBooking] = useState(null); // for details panel
  const [showNewBookingModal, setShowNewBookingModal] = useState(false);
  const [showIgStoryModal, setShowIgStoryModal] = useState(null); // holds feedback object
  const [otpVerifyInput, setOtpVerifyInput] = useState('');
  const [activeRoomModal, setActiveRoomModal] = useState(null); // { room, booking }
  
  // New Booking Form State
  const [newGuestName, setNewGuestName] = useState('');
  const [newGuestPhone, setNewGuestPhone] = useState('');
  const [newGuestEmail, setNewGuestEmail] = useState('');
  const [newRoomType, setNewRoomType] = useState('');
  const [newCheckIn, setNewCheckIn] = useState('');
  const [newCheckOut, setNewCheckOut] = useState('');
  const [newGuestsCount, setNewGuestsCount] = useState(2);
  const [newVegCount, setNewVegCount] = useState(0);
  const [newNonVegCount, setNewNonVegCount] = useState(0);
  const [newAddons, setNewAddons] = useState([]); // array of addon IDs
  const [newPaymentMode, setNewPaymentMode] = useState('CASH');
  const [newAdvancePaid, setNewAdvancePaid] = useState(0);
  const [selectedRoomId, setSelectedRoomId] = useState('');

  // Available addons based on resort
  const addonsConfig = {
    'forest-county-id-placeholder': [
      { id: 'forest_campfire_id', name: 'Campfire Session', price: 500 },
      { id: 'forest_trekking_id', name: 'Guided Trekking', price: 1000 }
    ],
    'waterfront-resort-id-placeholder': [
      { id: 'waterfront_sports_id', name: 'Water Sports', price: 2000 },
      { id: 'waterfront_dinner_id', name: 'Candlelight Dinner', price: 3500 }
    ],
    'rustic-farmhouse-id-placeholder': [
      { id: 'farmhouse_tour_id', name: 'Strawberry Farm Tour', price: 800 },
      { id: 'farmhouse_cart_id', name: 'Bullock Cart Ride', price: 500 }
    ]
  };

  // Mock login choices for dev/testing ease
  const loginOptions = [
    { name: 'Rahul (Forest County)', role: 'RECEPTIONIST', resortId: 'forest-county-id-placeholder', resortName: 'Forest County' },
    { name: 'Amit (Waterfront)', role: 'RECEPTIONIST', resortId: 'waterfront-resort-id-placeholder', resortName: 'Waterfront Resort' },
    { name: 'Sanjay (Farmhouse)', role: 'RECEPTIONIST', resortId: 'rustic-farmhouse-id-placeholder', resortName: 'Rustic Farmhouse' }
  ];

  // Fetch Dashboard data
  const fetchData = async (resortId) => {
    try {
      // 1. Fetch Rooms
      const roomsRes = await fetch(`http://localhost:5000/api/rooms/resort/${resortId}`);
      const roomsData = await roomsRes.json();
      const roomsArray = Array.isArray(roomsData) ? roomsData : [];
      setRooms(roomsArray);

      // 2. Fetch Bookings
      const bookingsRes = await fetch(`http://localhost:5000/api/bookings?resortId=${resortId}`);
      const bookingsData = await bookingsRes.json();
      const bookingsArray = Array.isArray(bookingsData) ? bookingsData : [];
      setBookings(bookingsArray);

      // 3. Fetch Room Service Requests
      const rsRes = await fetch(`http://localhost:5000/api/room-service/resort/${resortId}`);
      const rsData = await rsRes.json();
      const rsArray = Array.isArray(rsData) ? rsData : [];
      setRoomServiceOrders(rsArray);

      // 4. Fetch Feedbacks
      const fbRes = await fetch(`http://localhost:5000/api/feedback/resort/${resortId}`);
      const fbData = await fbRes.json();
      const fbArray = Array.isArray(fbData) ? fbData : [];
      setFeedbacks(fbArray);

      // Calculate Stats
      const today = new Date().toDateString();
      const todayCheckins = bookingsArray.filter(b => new Date(b.checkIn).toDateString() === today && b.status === 'CONFIRMED').length;
      const todayCheckouts = bookingsArray.filter(b => new Date(b.checkOut).toDateString() === today && b.status === 'CHECKED_IN').length;
      
      const occupiedRooms = roomsArray.filter(r => r.status === 'BOOKED').length;
      const occupancyPercentage = roomsArray.length > 0 ? Math.round((occupiedRooms / roomsArray.length) * 100) : 0;
      
      const todayRev = bookingsArray
        .filter(b => b.status !== 'CANCELLED')
        .reduce((sum, curr) => sum + curr.advancePaid, 0);

      setStats({
        checkIns: todayCheckins,
        checkOuts: todayCheckouts,
        occupancy: occupancyPercentage,
        revenue: todayRev
      });

      // Calculate Meal counts
      const vegMeals = bookingsArray
        .filter(b => b.status === 'CHECKED_IN' || b.status === 'CONFIRMED')
        .reduce((sum, curr) => sum + curr.vegCount, 0);
      const nonVegMeals = bookingsArray
        .filter(b => b.status === 'CHECKED_IN' || b.status === 'CONFIRMED')
        .reduce((sum, curr) => sum + curr.nonVegCount, 0);
      setKitchenCounts({ veg: vegMeals, nonVeg: nonVegMeals });

    } catch (error) {
      console.error('Error fetching dashboard details:', error);
    }
  };

  // Socket triggers
  useEffect(() => {
    if (!user) return;

    // Connect Socket.io
    socket = io('http://localhost:5000');

    socket.on('connect', () => {
      console.log('Admin dashboard connected to socket server:', socket.id);
      socket.emit('join_resort', user.resortId);
    });

    // Handle real-time updates
    socket.on('room_status_changed', () => fetchData(user.resortId));
    socket.on('booking_created', () => fetchData(user.resortId));
    socket.on('booking_updated', () => fetchData(user.resortId));
    socket.on('new_room_service_order', () => fetchData(user.resortId));
    socket.on('room_service_order_updated', () => fetchData(user.resortId));
    socket.on('new_pending_feedback', () => fetchData(user.resortId));

    // Fetch initial data
    fetchData(user.resortId);

    return () => {
      socket.disconnect();
    };
  }, [user]);

  // Update Room Status
  const handleUpdateRoomStatus = async (roomId, newStatus) => {
    try {
      const response = await fetch(`http://localhost:5000/api/rooms/${roomId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (response.ok) {
        fetchData(user.resortId);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Verify OTP & Check In
  const handleVerifyOtpAndCheckin = async () => {
    if (!selectedBooking || !otpVerifyInput) return;
    try {
      const res = await fetch(`http://localhost:5000/api/bookings/${selectedBooking.id}/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: otpVerifyInput })
      });
      const data = await res.json();
      if (res.ok) {
        alert('Check-In Successful! Welcome WhatsApp alert dispatched.');
        setSelectedBooking(null);
        setOtpVerifyInput('');
        fetchData(user.resortId);
      } else {
        alert(data.error || 'Invalid OTP code');
      }
    } catch (error) {
      console.error(error);
    }
  };

  // Approve Feedback
  const handleFeedbackApproval = async (id, approvedStatus) => {
    try {
      const response = await fetch(`http://localhost:5000/api/feedback/${id}/approve`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved: approvedStatus })
      });
      if (response.ok) {
        fetchData(user.resortId);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Update Room Service Status
  const handleUpdateRoomServiceStatus = async (orderId, newStatus) => {
    try {
      const response = await fetch(`http://localhost:5000/api/room-service/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (response.ok) {
        fetchData(user.resortId);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Click on a room card handler
  const handleRoomClick = (room) => {
    if (room.status === 'BOOKED') {
      const activeBooking = bookings.find(b => b.roomId === room.id && (b.status === 'CHECKED_IN' || b.status === 'CONFIRMED'));
      setActiveRoomModal({ room, booking: activeBooking });
    } else if (room.status === 'DIRTY') {
      if (confirm(`Do you want to mark ${room.name} as clean and AVAILABLE?`)) {
        handleUpdateRoomStatus(room.id, 'AVAILABLE');
      }
    } else if (room.status === 'AVAILABLE') {
      // Open new booking form with this room selected
      setSelectedRoomId(room.id);
      const roomDetails = rooms.find(r => r.id === room.id);
      if (roomDetails) {
        setNewRoomType(roomDetails.type);
      }
      setShowNewBookingModal(true);
    } else if (room.status === 'MAINTENANCE') {
      if (confirm(`Do you want to end maintenance for ${room.name} and mark it as AVAILABLE?`)) {
        handleUpdateRoomStatus(room.id, 'AVAILABLE');
      }
    }
  };

  // Check out guest API call
  const handleCheckoutGuest = async (bookingId) => {
    try {
      const response = await fetch(`http://localhost:5000/api/bookings/${bookingId}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (response.ok) {
        alert('Guest checked out successfully! Room status set to DIRTY for cleaning.');
        setActiveRoomModal(null);
        fetchData(user.resortId);
      } else {
        const err = await response.json();
        alert(err.error || 'Failed to check out guest.');
      }
    } catch (err) {
      console.error(err);
      alert('Error communicating with server.');
    }
  };

  // Manual Walk-in Booking Submission
  const handleCreateWalkinBooking = async (e) => {
    e.preventDefault();
    if (!newGuestName || !newGuestPhone || !newCheckIn || !newCheckOut || !selectedRoomId) {
      alert('Please fill in all required fields.');
      return;
    }

    try {
      const mappedAddons = newAddons.map(id => ({ addonId: id, quantity: 1 }));

      const response = await fetch('http://localhost:5000/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resortId: user.resortId,
          roomId: selectedRoomId,
          guestName: newGuestName,
          guestPhone: newGuestPhone,
          guestEmail: newGuestEmail,
          checkIn: newCheckIn,
          checkOut: newCheckOut,
          vegCount: newVegCount,
          nonVegCount: newNonVegCount,
          advancePaid: parseFloat(newAdvancePaid) || 0,
          addons: mappedAddons,
          paymentMode: newPaymentMode
        })
      });

      const data = await response.json();
      if (response.ok) {
        alert('Walk-in booking created successfully! SMS dispatched.');
        setShowNewBookingModal(false);
        // Reset form
        setNewGuestName('');
        setNewGuestPhone('');
        setNewCheckIn('');
        setNewCheckOut('');
        setNewAdvancePaid(0);
        fetchData(user.resortId);
      } else {
        alert(data.error || 'Failed to create booking');
      }
    } catch (error) {
      console.error(error);
    }
  };

  // 1. LOGIN SCREEN
  if (!user) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center p-6">
        <div className="bg-white border border-beige rounded-3xl p-8 shadow-xl max-w-md w-full flex flex-col gap-6 text-center">
          <div className="flex flex-col items-center gap-2">
            <div className="w-16 h-16 rounded-full bg-maroon border-[3px] border-gold flex items-center justify-center shadow-md">
              <span className="text-white font-extrabold text-2xl font-display">शौ</span>
            </div>
            <h1 className="text-maroon font-bold text-2xl tracking-wide font-sans">Shauryawada Reception</h1>
            <p className="text-xs text-brown/60">Choose your resort profile below to log in</p>
          </div>

          <div className="flex flex-col gap-3">
            {loginOptions.map((opt) => (
              <button
                key={opt.resortId}
                onClick={() => setUser(opt)}
                className="w-full py-4 px-5 border border-beige rounded-2xl bg-cream-light text-maroon font-bold text-sm text-left hover:border-gold hover:bg-gold/5 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-between shadow-sm"
              >
                <span>{opt.resortName} Desk</span>
                <span className="text-xs text-brown/50 font-normal">Receptionist</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-light flex flex-col">
      
      {/* Sticky Top Header */}
      <header className="h-16 bg-maroon text-white flex items-center justify-between px-6 shadow-md border-b-2 border-gold/40">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-cream border border-gold flex items-center justify-center">
            <span className="text-maroon font-extrabold text-sm font-display">शौ</span>
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-sm leading-none">{user.resortName} Dashboard</span>
            <span className="text-[10px] text-white/70">Reception Portal</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-xs bg-black/25 px-3 py-1.5 rounded-lg">
            <span className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse" />
            <span className="font-semibold text-white/90">Live Sync Active</span>
          </div>
          <div className="flex items-center gap-2 text-xs border-l border-white/20 pl-4">
            <span className="font-medium text-white/90">{user.name}</span>
            <button 
              onClick={() => setUser(null)}
              className="p-1 hover:bg-white/10 rounded-md text-white/80 hover:text-white transition-colors"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex">
        
        {/* Left Navigation Sidebar */}
        <aside className="w-64 bg-cream border-r border-beige p-5 flex flex-col justify-between">
          <div className="flex flex-col gap-2">
            
            {/* Dashboard Link */}
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`w-full py-3 px-4 rounded-xl font-semibold text-xs flex items-center gap-3 transition-all ${
                activeTab === 'dashboard' ? 'bg-maroon text-white shadow-sm' : 'text-brown/70 hover:bg-cream-light hover:text-maroon'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              Overview Dashboard
            </button>

            {/* Bookings Link */}
            <button 
              onClick={() => setActiveTab('bookings')}
              className={`w-full py-3 px-4 rounded-xl font-semibold text-xs flex items-center gap-3 transition-all ${
                activeTab === 'bookings' ? 'bg-maroon text-white shadow-sm' : 'text-brown/70 hover:bg-cream-light hover:text-maroon'
              }`}
            >
              <CalendarRange className="w-4 h-4" />
              Bookings Management
            </button>

            {/* Room Status / Housekeeping Board */}
            <button 
              onClick={() => setActiveTab('rooms')}
              className={`w-full py-3 px-4 rounded-xl font-semibold text-xs flex items-center gap-3 transition-all ${
                activeTab === 'rooms' ? 'bg-maroon text-white shadow-sm' : 'text-brown/70 hover:bg-cream-light hover:text-maroon'
              }`}
            >
              <BedDouble className="w-4 h-4" />
              Housekeeping Board
            </button>

            {/* Room Service Link */}
            <button 
              onClick={() => setActiveTab('room-service')}
              className={`w-full py-3 px-4 rounded-xl font-semibold text-xs flex items-center gap-3 transition-all ${
                activeTab === 'room-service' ? 'bg-maroon text-white shadow-sm' : 'text-brown/70 hover:bg-cream-light hover:text-maroon'
              }`}
            >
              <BellRing className="w-4 h-4" />
              Room Service Feed
              {roomServiceOrders.filter(o => o.status === 'RECEIVED').length > 0 && (
                <span className="ml-auto w-5 h-5 bg-gold text-maroon font-bold text-[10px] rounded-full flex items-center justify-center animate-bounce">
                  {roomServiceOrders.filter(o => o.status === 'RECEIVED').length}
                </span>
              )}
            </button>

            {/* Guest Feedback Link */}
            <button 
              onClick={() => setActiveTab('feedback')}
              className={`w-full py-3 px-4 rounded-xl font-semibold text-xs flex items-center gap-3 transition-all ${
                activeTab === 'feedback' ? 'bg-maroon text-white shadow-sm' : 'text-brown/70 hover:bg-cream-light hover:text-maroon'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              Guest Reviews Queue
              {feedbacks.filter(f => !f.approved).length > 0 && (
                <span className="ml-auto w-5 h-5 bg-gold text-maroon font-bold text-[10px] rounded-full flex items-center justify-center">
                  {feedbacks.filter(f => !f.approved).length}
                </span>
              )}
            </button>

          </div>

          <div className="bg-cream-light border border-beige p-4 rounded-2xl text-center">
            <span className="text-[10px] text-brown/50 font-sans block mb-1">CURRENT DESK</span>
            <span className="text-maroon font-bold text-xs font-sans">{user.resortName}</span>
          </div>
        </aside>

        {/* Main Content Workspace */}
        <main className="flex-1 p-8 flex flex-col gap-6 overflow-y-auto max-w-6xl">
          
          {/* TAB 1: OVERVIEW DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="flex flex-col gap-6">
              
              {/* Stat Cards */}
              <div className="grid grid-cols-4 gap-6">
                <div className="bg-white border border-beige p-5 rounded-2xl shadow-sm flex flex-col gap-2">
                  <span className="text-xs text-brown/50 font-sans font-semibold uppercase">Today's Check-ins</span>
                  <span className="text-maroon font-bold text-3xl font-mono">{stats.checkIns}</span>
                </div>
                <div className="bg-white border border-beige p-5 rounded-2xl shadow-sm flex flex-col gap-2">
                  <span className="text-xs text-brown/50 font-sans font-semibold uppercase">Today's Check-outs</span>
                  <span className="text-maroon font-bold text-3xl font-mono">{stats.checkOuts}</span>
                </div>
                <div className="bg-white border border-beige p-5 rounded-2xl shadow-sm flex flex-col gap-2">
                  <span className="text-xs text-brown/50 font-sans font-semibold uppercase">Resort Occupancy</span>
                  <span className="text-maroon font-bold text-3xl font-mono">{stats.occupancy}%</span>
                </div>
                <div className="bg-white border border-beige p-5 rounded-2xl shadow-sm flex flex-col gap-2">
                  <span className="text-xs text-brown/50 font-sans font-semibold uppercase">Today's Revenue</span>
                  <span className="text-maroon font-bold text-3xl font-mono text-green-600">₹{stats.revenue}</span>
                </div>
              </div>

              {/* Room Status Tiles Grid */}
              <div className="bg-white border border-beige rounded-2xl p-6 shadow-sm flex flex-col gap-4">
                <div className="flex justify-between items-center border-b border-beige pb-3">
                  <h3 className="text-maroon font-bold text-base font-sans">Live Room Status Grid</h3>
                  
                  {/* Legend */}
                  <div className="flex items-center gap-4 text-xs font-semibold text-brown/70">
                    <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-green-500 rounded-md border border-green-600" /> Available</span>
                    <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-red-500 rounded-md border border-red-600" /> Booked</span>
                    <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-yellow-500 rounded-md border border-yellow-600" /> Dirty</span>
                    <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-orange-500 rounded-md border border-orange-600" /> Maintenance</span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4 mt-2">
                  {rooms.map((room) => {
                    const statusColors = {
                      AVAILABLE: 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100',
                      BOOKED: 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100',
                      DIRTY: 'bg-yellow-50 text-yellow-700 border-yellow-200 hover:bg-yellow-100',
                      MAINTENANCE: 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                    };

                    return (
                      <div 
                        key={room.id}
                        onClick={() => handleRoomClick(room)}
                        className={`border rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-sm hover:scale-[1.02] cursor-pointer active:scale-95 transition-all ${statusColors[room.status]}`}
                      >
                        <div>
                          <h4 className="font-bold text-sm">{room.name}</h4>
                          <span className="text-[10px] opacity-75">{room.type}</span>
                        </div>

                        <div className="flex justify-between items-center text-[9px] font-bold uppercase tracking-wider mt-1 pt-1.5 border-t border-brown/5">
                          <span>Status:</span>
                          <span className={`px-2 py-0.5 rounded font-mono ${
                            room.status === 'AVAILABLE' ? 'bg-green-600 text-white' :
                            room.status === 'BOOKED' ? 'bg-red-600 text-white' :
                            room.status === 'DIRTY' ? 'bg-yellow-600 text-brown' :
                            'bg-orange-600 text-white'
                          }`}>
                            {room.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Kitchen Analytics Panel */}
              <div className="bg-white border border-beige rounded-2xl p-6 shadow-sm flex flex-col gap-4 max-w-md">
                <h3 className="text-maroon font-bold text-base font-sans border-b border-beige pb-3">Today's Kitchen Counts</h3>
                
                <div className="grid grid-cols-2 gap-4 py-2">
                  <div className="bg-green-50 border border-green-150 p-4 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="text-2xl">🟢</span>
                      <span className="text-xs font-semibold text-green-800 ml-2">Veg Meals</span>
                    </div>
                    <span className="font-mono font-bold text-2xl text-green-700">{kitchenCounts.veg}</span>
                  </div>

                  <div className="bg-red-50 border border-red-150 p-4 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="text-2xl">🔴</span>
                      <span className="text-xs font-semibold text-red-800 ml-2">Non-Veg</span>
                    </div>
                    <span className="font-mono font-bold text-2xl text-red-700">{kitchenCounts.nonVeg}</span>
                  </div>
                </div>
                <p className="text-[10px] text-brown/50 text-center">Meals totals reflect currently checked-in and upcoming confirmed guests today.</p>
              </div>

            </div>
          )}

          {/* TAB 2: BOOKINGS TABLE */}
          {activeTab === 'bookings' && (
            <div className="flex flex-col gap-6">
              
              <div className="flex justify-between items-center">
                <h2 className="text-maroon font-bold text-xl font-sans">Bookings Registry</h2>
                <button 
                  onClick={() => {
                    // Set default room selection
                    if (rooms.length > 0) setSelectedRoomId(rooms[0].id);
                    setShowNewBookingModal(true);
                  }}
                  className="bg-maroon text-white font-bold text-xs py-2 px-4 rounded-xl shadow-md hover:bg-maroon-dark transition-all flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Add Walk-In Booking
                </button>
              </div>

              {/* Data Table */}
              <div className="bg-white border border-beige rounded-2xl shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-maroon text-white uppercase font-sans tracking-wider border-b border-gold/40">
                      <th className="p-4">Guest</th>
                      <th className="p-4">Room</th>
                      <th className="p-4">Check In</th>
                      <th className="p-4">Check Out</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Balance Due</th>
                      <th className="p-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-beige/40">
                    {bookings.map((booking) => (
                      <tr key={booking.id} className="hover:bg-cream-light/30 transition-colors">
                        <td className="p-4 font-semibold text-brown">{booking.guestName}</td>
                        <td className="p-4">{booking.room.name}</td>
                        <td className="p-4 font-mono">{new Date(booking.checkIn).toLocaleDateString()}</td>
                        <td className="p-4 font-mono">{new Date(booking.checkOut).toLocaleDateString()}</td>
                        <td className="p-4">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] border ${
                            booking.status === 'CONFIRMED' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                            booking.status === 'CHECKED_IN' ? 'bg-green-50 text-green-700 border-green-200' :
                            booking.status === 'CHECKED_OUT' ? 'bg-brown/10 text-brown/60 border-brown/10' :
                            'bg-red-50 text-red-700 border-red-200'
                          }`}>
                            {booking.status}
                          </span>
                        </td>
                        <td className="p-4 font-mono font-bold text-maroon">₹{booking.balanceDue}</td>
                        <td className="p-4 text-center">
                          <button 
                            onClick={() => setSelectedBooking(booking)}
                            className="bg-cream border border-beige hover:border-gold hover:bg-gold/5 text-maroon px-3 py-1.5 rounded-lg font-bold"
                          >
                            Details & Action
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

            </div>
          )}

          {/* TAB 3: HOUSEKEEPING KANBAN BOARD */}
          {activeTab === 'rooms' && (
            <div className="flex flex-col gap-6">
              <h2 className="text-maroon font-bold text-xl font-sans">Housekeeping Kanban Board</h2>
              
              <div className="grid grid-cols-4 gap-6">
                
                {/* Column 1: Available */}
                <div className="bg-white border border-beige rounded-2xl p-4 flex flex-col gap-3 min-h-[400px]">
                  <h3 className="text-green-700 font-bold text-xs uppercase border-b border-green-100 pb-2 flex justify-between">
                    <span>Available</span>
                    <span className="font-mono bg-green-50 px-2 py-0.5 rounded-full">{rooms.filter(r => r.status === 'AVAILABLE').length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {rooms.filter(r => r.status === 'AVAILABLE').map(room => (
                      <div key={room.id} className="bg-cream-light border border-beige p-3.5 rounded-xl shadow-sm flex flex-col gap-2">
                        <span className="font-bold text-xs text-brown">{room.name}</span>
                        <div className="flex justify-between items-center text-[10px] text-brown/60 border-t border-beige/40 pt-2">
                          <span>Set status:</span>
                          <button onClick={() => handleUpdateRoomStatus(room.id, 'DIRTY')} className="text-yellow-600 font-bold hover:underline">Mark Dirty</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Column 2: Booked */}
                <div className="bg-white border border-beige rounded-2xl p-4 flex flex-col gap-3 min-h-[400px]">
                  <h3 className="text-red-700 font-bold text-xs uppercase border-b border-red-100 pb-2 flex justify-between">
                    <span>Active Booked</span>
                    <span className="font-mono bg-red-50 px-2 py-0.5 rounded-full">{rooms.filter(r => r.status === 'BOOKED').length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {rooms.filter(r => r.status === 'BOOKED').map(room => (
                      <div key={room.id} className="bg-cream-light border border-beige p-3.5 rounded-xl shadow-sm flex flex-col gap-2">
                        <span className="font-bold text-xs text-brown">{room.name}</span>
                        <div className="flex justify-between items-center text-[10px] text-brown/60 border-t border-beige/40 pt-2">
                          <span>Set status:</span>
                          <button onClick={() => handleUpdateRoomStatus(room.id, 'DIRTY')} className="text-yellow-600 font-bold hover:underline">Mark Dirty</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Column 3: Dirty */}
                <div className="bg-white border border-beige rounded-2xl p-4 flex flex-col gap-3 min-h-[400px]">
                  <h3 className="text-yellow-700 font-bold text-xs uppercase border-b border-yellow-100 pb-2 flex justify-between">
                    <span>Dirty / Housekeeping</span>
                    <span className="font-mono bg-yellow-50 px-2 py-0.5 rounded-full">{rooms.filter(r => r.status === 'DIRTY').length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {rooms.filter(r => r.status === 'DIRTY').map(room => (
                      <div key={room.id} className="bg-cream-light border border-beige p-3.5 rounded-xl shadow-sm flex flex-col gap-2">
                        <span className="font-bold text-xs text-brown">{room.name}</span>
                        <div className="flex justify-between items-center text-[10px] text-brown/60 border-t border-beige/40 pt-2">
                          <button onClick={() => handleUpdateRoomStatus(room.id, 'AVAILABLE')} className="text-green-700 font-bold hover:underline">Clean Room</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Column 4: Maintenance */}
                <div className="bg-white border border-beige rounded-2xl p-4 flex flex-col gap-3 min-h-[400px]">
                  <h3 className="text-orange-700 font-bold text-xs uppercase border-b border-orange-100 pb-2 flex justify-between">
                    <span>Maintenance</span>
                    <span className="font-mono bg-orange-50 px-2 py-0.5 rounded-full">{rooms.filter(r => r.status === 'MAINTENANCE').length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {rooms.filter(r => r.status === 'MAINTENANCE').map(room => (
                      <div key={room.id} className="bg-cream-light border border-beige p-3.5 rounded-xl shadow-sm flex flex-col gap-2">
                        <span className="font-bold text-xs text-brown">{room.name}</span>
                        <div className="flex justify-between items-center text-[10px] text-brown/60 border-t border-beige/40 pt-2">
                          <button onClick={() => handleUpdateRoomStatus(room.id, 'AVAILABLE')} className="text-green-700 font-bold hover:underline">Complete Fix</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* TAB 4: ROOM SERVICE orders */}
          {activeTab === 'room-service' && (
            <div className="flex flex-col gap-6">
              <h2 className="text-maroon font-bold text-xl font-sans">In-Room Service Live Feed</h2>
              
              <div className="flex flex-col gap-4">
                {roomServiceOrders.length === 0 ? (
                  <div className="bg-white border border-beige p-8 rounded-2xl text-center text-brown/60">No active room service requests.</div>
                ) : (
                  roomServiceOrders.map((order) => (
                    <div 
                      key={order.id} 
                      className="bg-white border border-beige p-5 rounded-2xl shadow-sm flex justify-between items-center"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-3">
                          <span className="bg-gold text-maroon font-extrabold text-[10px] px-2 py-0.5 rounded-full">
                            {order.roomName}
                          </span>
                          <span className="font-bold text-sm text-brown">{order.item} (x{order.quantity})</span>
                        </div>
                        <span className="text-[10px] text-brown/50">Requested {new Date(order.createdAt).toLocaleTimeString()}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-lg border ${
                          order.status === 'RECEIVED' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                          order.status === 'PREPARING' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                          'bg-green-50 text-green-700 border-green-200'
                        }`}>
                          {order.status}
                        </span>

                        <div className="flex gap-1.5">
                          {order.status === 'RECEIVED' && (
                            <button 
                              onClick={() => handleUpdateRoomServiceStatus(order.id, 'PREPARING')}
                              className="bg-yellow-500 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg active:scale-95 transition-transform"
                            >
                              Start Preparing
                            </button>
                          )}
                          {order.status === 'PREPARING' && (
                            <button 
                              onClick={() => handleUpdateRoomServiceStatus(order.id, 'ON_THE_WAY')}
                              className="bg-blue-500 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg active:scale-95 transition-transform"
                            >
                              Dispatch Order
                            </button>
                          )}
                          {order.status === 'ON_THE_WAY' && (
                            <button 
                              onClick={() => handleUpdateRoomServiceStatus(order.id, 'DELIVERED')}
                              className="bg-green-600 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg active:scale-95 transition-transform"
                            >
                              Mark Delivered
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 5: GUEST REVIEW QUEUE */}
          {activeTab === 'feedback' && (
            <div className="flex flex-col gap-6">
              <h2 className="text-maroon font-bold text-xl font-sans">Guest Review Approval Queue</h2>

              <div className="grid grid-cols-2 gap-6">
                {feedbacks.map((fb) => (
                  <div 
                    key={fb.id}
                    className={`bg-white border rounded-2xl p-5 shadow-sm flex flex-col gap-3 relative ${
                      fb.approved ? 'border-green-200 bg-green-50/10' : 'border-beige'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-bold text-sm text-brown">{fb.guestName}</span>
                        <div className="flex gap-1 mt-0.5">
                          {Array.from({ length: fb.rating }).map((_, idx) => (
                            <span key={idx} className="text-gold text-xs">★</span>
                          ))}
                        </div>
                      </div>
                      <span className="text-[10px] text-brown/50">{new Date(fb.createdAt).toLocaleDateString()}</span>
                    </div>

                    <p className="text-xs text-brown/80 italic font-sans leading-relaxed">
                      "{fb.message}"
                    </p>

                    <div className="flex justify-between items-center border-t border-beige/40 pt-3 mt-1">
                      {/* Approve Toggle */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleFeedbackApproval(fb.id, !fb.approved)}
                          className={`font-bold text-[10px] py-1.5 px-3 rounded-lg border transition-all active:scale-95 ${
                            fb.approved 
                              ? 'bg-green-600 text-white border-green-600' 
                              : 'bg-cream text-maroon border-beige hover:border-gold'
                          }`}
                        >
                          {fb.approved ? '✓ Approved for Website' : 'Approve Review'}
                        </button>
                      </div>

                      {/* Instagram image trigger */}
                      {fb.rating >= 4 && (
                        <button 
                          onClick={() => setShowIgStoryModal(fb)}
                          className="text-[10px] font-bold text-maroon hover:underline flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-gold" /> IG Story Asset
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </main>
      </div>

      {/* DETAIL SIDE PANEL (Slide-in) */}
      {selectedBooking && (
        <div className="fixed inset-y-0 right-0 w-[420px] bg-white border-l border-beige shadow-2xl p-6 flex flex-col justify-between z-50">
          <div className="flex flex-col gap-6">
            <div className="flex justify-between items-start border-b border-beige pb-3">
              <div>
                <span className="text-[10px] font-bold text-gold uppercase tracking-wider">Booking Action Panel</span>
                <h3 className="text-maroon font-bold text-lg mt-0.5">{selectedBooking.guestName}</h3>
              </div>
              <button 
                onClick={() => { setSelectedBooking(null); setOtpVerifyInput(''); }}
                className="p-1 hover:bg-cream rounded-md text-brown/50 hover:text-maroon"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="flex flex-col gap-4 text-xs text-brown">
              <div className="flex justify-between">
                <span className="text-brown/50">Room / Cottage:</span>
                <span className="font-semibold">{selectedBooking.room.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-brown/50">Date Span:</span>
                <span className="font-medium">
                  {new Date(selectedBooking.checkIn).toLocaleDateString()} to {new Date(selectedBooking.checkOut).toLocaleDateString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-brown/50">Contact WhatsApp:</span>
                <span className="font-mono">{selectedBooking.guestPhone}</span>
              </div>
              <div className="flex justify-between border-t border-beige/40 pt-3">
                <span className="text-brown/50">Advance Paid:</span>
                <span className="font-mono font-bold text-green-600">₹{selectedBooking.advancePaid}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-brown/50">Remaining Balance:</span>
                <span className="font-mono font-bold text-maroon text-sm">₹{selectedBooking.balanceDue}</span>
              </div>

              {/* Actions depending on booking status */}
              {selectedBooking.status === 'CONFIRMED' && (
                <div className="bg-cream border border-gold/40 p-4 rounded-xl flex flex-col gap-3 mt-4">
                  <h4 className="text-maroon font-bold text-[10px] uppercase tracking-wider text-center">Verify Check-In OTP</h4>
                  <div className="flex gap-2">
                    <input 
                      type="text"
                      maxLength={6}
                      value={otpVerifyInput}
                      onChange={(e) => setOtpVerifyInput(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="flex-1 h-10 border border-beige rounded-lg px-3 text-center font-mono font-bold text-sm text-brown focus:outline-none focus:ring-1 focus:ring-maroon"
                    />
                    <button 
                      onClick={handleVerifyOtpAndCheckin}
                      className="bg-maroon hover:bg-maroon-dark text-white font-bold text-xs px-4 rounded-lg active:scale-95 transition-transform"
                    >
                      Verify & Check-In
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <button 
            onClick={() => { setSelectedBooking(null); setOtpVerifyInput(''); }}
            className="w-full py-3 border border-beige rounded-xl font-bold text-xs text-brown/60 hover:bg-cream-light text-center"
          >
            Close Panel
          </button>
        </div>
      )}

      {/* MANUAL WALK-IN BOOKING MODAL */}
      {showNewBookingModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-6 backdrop-blur-sm">
          <form 
            onSubmit={handleCreateWalkinBooking}
            className="bg-white border border-beige rounded-3xl p-6 shadow-2xl max-w-lg w-full flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center border-b border-beige pb-3">
              <h3 className="text-maroon font-bold text-base font-sans">New Walk-In / Phone Booking</h3>
              <button 
                type="button"
                onClick={() => setShowNewBookingModal(false)}
                className="text-brown/50 hover:text-maroon"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">Guest Name</label>
                <input 
                  required
                  type="text"
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  placeholder="e.g. Rahul Patil"
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">WhatsApp Number</label>
                <input 
                  required
                  type="tel"
                  value={newGuestPhone}
                  onChange={(e) => setNewGuestPhone(e.target.value)}
                  placeholder="e.g. +91917208124194"
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">Check-In Date</label>
                <input 
                  required
                  type="date"
                  value={newCheckIn}
                  onChange={(e) => setNewCheckIn(e.target.value)}
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">Check-Out Date</label>
                <input 
                  required
                  type="date"
                  value={newCheckOut}
                  onChange={(e) => setNewCheckOut(e.target.value)}
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">Assign Room</label>
                <select
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown cursor-pointer"
                >
                  {rooms.map(r => (
                    <option key={r.id} value={r.id}>{r.name} ({r.type} - ₹{r.basePrice}/night)</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">Total Guests</label>
                <input 
                  type="number"
                  min={1}
                  value={newGuestsCount}
                  onChange={(e) => setNewGuestsCount(parseInt(e.target.value))}
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">Veg Meals Required</label>
                <input 
                  type="number"
                  min={0}
                  value={newVegCount}
                  onChange={(e) => setNewVegCount(parseInt(e.target.value))}
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-brown/60 uppercase">Non-Veg Meals</label>
                <input 
                  type="number"
                  min={0}
                  value={newNonVegCount}
                  onChange={(e) => setNewNonVegCount(parseInt(e.target.value))}
                  className="h-10 border border-beige rounded-lg px-3 focus:outline-none text-brown"
                />
              </div>
            </div>

            {/* Addons Checklist */}
            <div className="flex flex-col gap-1.5 text-xs">
              <label className="font-bold text-brown/60 uppercase">Select Extras / Addons</label>
              <div className="flex gap-4">
                {(addonsConfig[user.resortId] || []).map(addon => {
                  const isChecked = newAddons.includes(addon.id);
                  return (
                    <label key={addon.id} className="flex items-center gap-2 font-medium cursor-pointer">
                      <input 
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          setNewAddons(prev => 
                            isChecked ? prev.filter(id => id !== addon.id) : [...prev, addon.id]
                          );
                        }}
                        className="w-4 h-4 accent-maroon border-beige rounded"
                      />
                      <span>{addon.name} (₹{addon.price})</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Payment Section */}
            <div className="bg-cream border border-gold/40 p-4 rounded-xl flex flex-col gap-3 mt-2">
              <h4 className="text-maroon font-bold text-xs uppercase tracking-wider">Payment Processing</h4>
              
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-brown/60">Collection Mode</label>
                  <select
                    value={newPaymentMode}
                    onChange={(e) => setNewPaymentMode(e.target.value)}
                    className="h-10 bg-white border border-beige rounded-lg px-3 focus:outline-none text-brown cursor-pointer"
                  >
                    <option value="CASH">1. Cash at Desk</option>
                    <option value="UPI">2. UPI / QR Scan</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-brown/60">Deposit Collected</label>
                  <input 
                    type="number"
                    min={0}
                    value={newAdvancePaid}
                    onChange={(e) => setNewAdvancePaid(e.target.value)}
                    className="h-10 bg-white border border-beige rounded-lg px-3 focus:outline-none text-brown"
                  />
                </div>
              </div>

              {/* Show UPI QR Code if UPI selected */}
              {newPaymentMode === 'UPI' && (
                <div className="flex flex-col items-center gap-1.5 border-t border-beige/40 pt-3 mt-1.5 text-center">
                  <div className="w-24 h-24 bg-white border-2 border-beige flex items-center justify-center p-2 rounded-lg">
                    {/* Simulated static UPI QR image representation */}
                    <span className="text-[10px] text-brown/50">UPI SCAN QR</span>
                  </div>
                  <span className="text-[9px] text-brown/60">Scan to pay directly into Resort Account</span>
                </div>
              )}
            </div>

            <button 
              type="submit"
              className="w-full py-3 bg-maroon text-white font-bold rounded-xl hover:bg-maroon-dark text-xs uppercase mt-2 shadow-md active:scale-95 transition-transform"
            >
              Create Booking & Send Confirmation
            </button>
          </form>
        </div>
      )}

      {/* INSTAGRAM STORY ASSET GENERATION MODAL */}
      {showIgStoryModal && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-6 backdrop-blur-md">
          <div className="bg-cream border-2 border-gold rounded-3xl p-6 shadow-2xl max-w-sm w-full flex flex-col gap-4 relative overflow-hidden">
            <button 
              onClick={() => setShowIgStoryModal(null)}
              className="absolute top-4 right-4 text-maroon hover:text-brown text-lg font-bold z-10"
            >
              ✕
            </button>

            {/* Instagram story format frame (9:16 aspect mock) */}
            <div className="w-full aspect-[9/16] bg-cream border-[6px] border-gold rounded-2xl p-6 relative flex flex-col justify-between items-center shadow-inner door-panel-left">
              
              {/* Top watermark */}
              <div className="flex flex-col items-center gap-1 pt-4 text-center">
                <div className="w-10 h-10 rounded-full bg-maroon border-2 border-gold flex items-center justify-center shadow-md">
                  <span className="text-white font-extrabold text-sm font-display">शौ</span>
                </div>
                <span className="text-[8px] font-bold text-maroon tracking-widest uppercase">SHAURYAWADA RESORTS</span>
              </div>

              {/* Review Center Frame */}
              <div className="w-full bg-white border border-beige p-6 rounded-2xl shadow-lg flex flex-col items-center gap-4 text-center my-auto">
                <span className="text-4xl">❝</span>
                <p className="text-xs text-brown/85 italic leading-relaxed font-sans px-2">
                  "{showIgStoryModal.message}"
                </p>
                <div className="flex flex-col items-center gap-1 border-t border-beige/40 pt-3 w-full">
                  <span className="font-bold text-maroon text-xs">{showIgStoryModal.guestName}</span>
                  <div className="flex gap-0.5 text-xs text-gold">
                    {Array.from({ length: showIgStoryModal.rating }).map((_, i) => (
                      <span key={i}>★</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer sticker */}
              <div className="flex flex-col items-center pb-4 text-center">
                <span className="text-[8px] font-semibold text-brown/50">FOLLOW OUR STORY ON INSTAGRAM</span>
                <span className="text-[10px] font-bold text-maroon">@shauryawada_resorts</span>
              </div>
            </div>

            <button 
              onClick={() => {
                alert('IG Story Image exported to gallery! (Mock Download)');
                setShowIgStoryModal(null);
              }}
              className="w-full py-3 bg-maroon text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 hover:bg-maroon-dark transition-all active:scale-[95]"
            >
              <Download className="w-4 h-4" /> Export Story Image
            </button>
          </div>
        </div>
      )}
      {/* ROOM OCCUPANCY & ACTION MODAL */}
      {activeRoomModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-6 backdrop-blur-sm">
          <div className="bg-white border-2 border-gold rounded-3xl p-6 shadow-2xl max-w-md w-full flex flex-col gap-5 relative text-left">
            <button 
              onClick={() => setActiveRoomModal(null)}
              className="absolute top-4 right-4 text-maroon hover:text-brown text-lg font-bold"
            >
              ✕
            </button>

            <div className="border-b border-beige pb-3">
              <h3 className="text-maroon font-bold text-lg font-sans flex items-center gap-2">
                <BedDouble className="w-5 h-5" /> {activeRoomModal.room.name}
              </h3>
              <p className="text-xs text-brown/65">{activeRoomModal.room.type} • Status: <span className="font-bold text-red-600">OCCUPIED</span></p>
            </div>

            {activeRoomModal.booking ? (
              <div className="flex flex-col gap-4 text-xs text-brown">
                <div className="bg-cream-light border border-beige p-4 rounded-xl flex flex-col gap-2.5">
                  <h4 className="text-maroon font-bold uppercase tracking-wider text-[10px]">Guest Information</h4>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4">
                    <div>
                      <span className="text-[10px] text-brown/60 block font-semibold">Guest Name</span>
                      <span className="font-bold text-sm text-brown">{activeRoomModal.booking.guestName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-brown/60 block font-semibold">WhatsApp Phone</span>
                      <span className="font-bold font-mono text-brown">{activeRoomModal.booking.guestPhone}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[10px] text-brown/60 block font-semibold">Email Address</span>
                      <span className="font-semibold text-brown">{activeRoomModal.booking.guestEmail || 'N/A'}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-cream-light border border-beige p-4 rounded-xl flex flex-col gap-2.5">
                  <h4 className="text-maroon font-bold uppercase tracking-wider text-[10px]">Stay Details</h4>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4">
                    <div>
                      <span className="text-[10px] text-brown/60 block font-semibold">Check-In</span>
                      <span className="font-bold font-mono text-brown">{new Date(activeRoomModal.booking.checkIn).toLocaleDateString()}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-brown/60 block font-semibold">Check-Out</span>
                      <span className="font-bold font-mono text-brown">{new Date(activeRoomModal.booking.checkOut).toLocaleDateString()}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-brown/60 block font-semibold">Veg Meals Today</span>
                      <span className="font-bold text-sm text-green-700">{activeRoomModal.booking.vegCount}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-brown/60 block font-semibold">Non-Veg Meals Today</span>
                      <span className="font-bold text-sm text-red-700">{activeRoomModal.booking.nonVegCount}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-cream-light border border-gold/30 p-4 rounded-xl flex flex-col gap-2.5">
                  <h4 className="text-maroon font-bold uppercase tracking-wider text-[10px]">Financial Summary</h4>
                  <div className="grid grid-cols-3 gap-x-2 text-center">
                    <div>
                      <span className="text-[9px] text-brown/60 block font-semibold">Deposit Paid</span>
                      <span className="font-bold text-green-700">₹{activeRoomModal.booking.advancePaid}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-brown/60 block font-semibold">Balance Due</span>
                      <span className="font-bold text-red-600">₹{activeRoomModal.booking.balanceDue}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-brown/60 block font-semibold">OTP Code</span>
                      <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-beige text-maroon">{activeRoomModal.booking.otp}</span>
                    </div>
                  </div>
                </div>

                {/* Actions row */}
                <div className="flex gap-3 mt-2">
                  <button
                    onClick={() => handleCheckoutGuest(activeRoomModal.booking.id)}
                    className="flex-1 py-3 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 shadow-md active:scale-95 transition-transform text-xs uppercase"
                  >
                    Check-Out Guest
                  </button>
                  <a
                    href={`http://localhost:5000/api/bookings/${activeRoomModal.booking.id}/invoice`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-3 px-4 bg-cream border border-beige hover:border-gold hover:bg-gold/5 text-maroon font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-sm text-xs"
                  >
                    <Download className="w-4 h-4" /> Invoice
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4 text-center py-4">
                <p className="text-xs text-brown/70">No active check-in record found in local cache for this room.</p>
                <button
                  onClick={() => handleUpdateRoomStatus(activeRoomModal.room.id, 'AVAILABLE')}
                  className="w-full py-2 bg-maroon text-white font-bold rounded-lg hover:bg-maroon-dark text-xs"
                >
                  Force Mark Available
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
