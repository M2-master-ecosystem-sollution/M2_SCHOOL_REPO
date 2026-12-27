/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-23: Hostel Management, Student Booking & Instant Printable Receipts
 * Strictly restricted to School OOS (management) and Student (booking & receipts) roles.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { BedDouble, CheckCircle2, Plus, Printer, Receipt, Trash2, X } from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { buildWhatsAppHref, formatMoney, opsRequest } from '../../lib/ops-api';

interface HostelRoom {
  id: string;
  hostelName: string;
  roomNumber: string;
  gender: 'Male' | 'Female' | 'Mixed';
  capacity: number;
  occupiedBeds: number;
  availableBeds: number;
  feePerTerm: number;
  amenities: string;
  status: 'available' | 'maintenance';
}

interface HostelBooking {
  id: string;
  receiptNumber: string;
  schoolName: string;
  roomId: string;
  hostelName: string;
  roomNumber: string;
  bedNumber: string;
  studentId: string;
  studentName: string;
  classLevel: string;
  termLabel: string;
  amountDue: number;
  amountPaid: number;
  paymentMethod: string;
  paymentReference: string;
  paymentStatus: 'paid' | 'pending';
  bookingStatus: 'confirmed' | 'cancelled';
  bookedAt: string;
  paidAt?: string;
}

export const HostelModule: React.FC = () => {
  const { activeTenant, userSession } = useM2Core();
  const isOosManager = userSession?.role === 'school_oos';
  const isStudent = userSession?.role === 'student';

  const [rooms, setRooms] = useState<HostelRoom[]>([]);
  const [bookings, setBookings] = useState<HostelBooking[]>([]);
  const [schoolName, setSchoolName] = useState(activeTenant.name);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin add room form
  const [hostelName, setHostelName] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Mixed'>('Male');
  const [capacity, setCapacity] = useState('4');
  const [feePerTerm, setFeePerTerm] = useState('');
  const [amenities, setAmenities] = useState('Bunk bed, wardrobe, study desk, fan');

  // Booking & payment modal
  const [bookingRoom, setBookingRoom] = useState<HostelRoom | null>(null);
  const [termLabel, setTermLabel] = useState('First Term 2026/2027');
  const [paymentMethod, setPaymentMethod] = useState<'Bank Transfer' | 'Card' | 'Mobile Money' | 'Cash'>('Bank Transfer');
  const [paymentReference, setPaymentReference] = useState('');
  const [adminStudentName, setAdminStudentName] = useState('');
  const [adminStudentId, setAdminStudentId] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  // Receipt modal
  const [activeReceipt, setActiveReceipt] = useState<HostelBooking | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ rooms: HostelRoom[]; bookings: HostelBooking[]; schoolName: string }>(
        `/api/ops/hostel?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setRooms(data.rooms || []);
      setBookings(data.bookings || []);
      setSchoolName(data.schoolName || activeTenant.name);
    } catch (err: any) {
      setError(err.message || 'Failed to load hostel data.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id, activeTenant.name]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await opsRequest('/api/ops/hostel/rooms', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          hostelName,
          roomNumber,
          gender,
          capacity: Number(capacity) || 4,
          feePerTerm: Number(feePerTerm),
          amenities,
        },
      });
      setHostelName('');
      setRoomNumber('');
      setFeePerTerm('');
      void loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to add hostel room.');
    }
  };

  const handleDeleteRoom = async (id: string) => {
    try {
      await opsRequest(`/api/ops/hostel/rooms/${id}?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        method: 'DELETE',
      });
      setRooms((prev) => prev.filter((r) => r.id !== id));
    } catch (err: any) {
      setError(err.message || 'Could not remove room.');
    }
  };

  const handleConfirmBookingAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingRoom) return;
    setBookingSubmitting(true);
    setError(null);
    try {
      const res = await opsRequest<{ booking: HostelBooking }>('/api/ops/hostel/bookings', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          roomId: bookingRoom.id,
          termLabel,
          paymentMethod,
          paymentReference: paymentReference || undefined,
          studentName: isOosManager ? adminStudentName : userSession?.fullName,
          studentId: isOosManager ? adminStudentId : userSession?.admissionNumber || userSession?.studentId,
        },
      });
      setBookingRoom(null);
      setPaymentReference('');
      setAdminStudentName('');
      setAdminStudentId('');
      setActiveReceipt(res.booking);
      void loadData();
    } catch (err: any) {
      setError(err.message || 'Booking payment failed.');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleCancelBooking = async (id: string) => {
    try {
      await opsRequest(`/api/ops/hostel/bookings/${id}/cancel`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id },
      });
      void loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to cancel booking.');
    }
  };

  if (!isOosManager && !isStudent) {
    return (
      <div className="m2-glass-card rounded-2xl p-6 text-center text-rose-300 border border-rose-500/40">
        Access Restricted: Hostel Management &amp; Booking is available only to School OOS and Student accounts.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="no-print m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <BedDouble className="w-5 h-5 text-cyan-400" />
          Hostel Management &amp; Booking
        </h2>
        <p className="text-xs text-slate-300 mt-0.5">
          {isOosManager
            ? `Manage boarding blocks, room capacity, student bookings, payments, and receipts at ${schoolName}.`
            : 'Browse available hostel rooms, book your bed space, pay your hostel fee, and print your official receipt.'}
        </p>
      </div>

      {error && (
        <div className="no-print rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Instant Printable Receipt View */}
      {activeReceipt && (
        <div className="m2-glass-card rounded-2xl p-6 border-2 border-emerald-400/70 bg-gradient-to-br from-slate-950 via-emerald-950/20 to-slate-950 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-700 pb-3">
            <div>
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4" /> Official Hostel Payment Receipt
              </div>
              <h3 className="text-lg font-extrabold text-white mt-0.5">{activeReceipt.schoolName}</h3>
              <p className="text-xs text-slate-400 font-mono">{activeReceipt.receiptNumber}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveReceipt(null)}
              className="no-print p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 cursor-pointer"
              title="Close Receipt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-1">
              <div className="text-slate-400">Student Name</div>
              <div className="font-bold text-white">{activeReceipt.studentName}</div>
              <div className="text-cyan-300 font-mono text-[11px]">{activeReceipt.studentId}</div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-1">
              <div className="text-slate-400">Allocation Details</div>
              <div className="font-bold text-white">
                {activeReceipt.hostelName} — Room {activeReceipt.roomNumber}
              </div>
              <div className="text-amber-300">{activeReceipt.bedNumber} · {activeReceipt.termLabel}</div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-1">
              <div className="text-slate-400">Payment Summary</div>
              <div className="text-lg font-extrabold text-emerald-300">{formatMoney(activeReceipt.amountPaid)}</div>
              <div className="text-slate-300">Status: <span className="text-emerald-300 font-bold uppercase">{activeReceipt.paymentStatus}</span></div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-1">
              <div className="text-slate-400">Transaction Reference</div>
              <div className="font-mono text-white">{activeReceipt.paymentReference}</div>
              <div className="text-slate-400">
                {activeReceipt.paymentMethod} · {new Date(activeReceipt.bookedAt).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print Receipt
            </button>
            <a
              href={buildWhatsAppHref(
                '',
                `Hostel Receipt - ${activeReceipt.schoolName}\nReceipt: ${activeReceipt.receiptNumber}\nStudent: ${activeReceipt.studentName}\nRoom: ${activeReceipt.hostelName} Room ${activeReceipt.roomNumber} (${activeReceipt.bedNumber})\nPaid: ${formatMoney(activeReceipt.amountPaid)} (${activeReceipt.paymentStatus.toUpperCase()})\nRef: ${activeReceipt.paymentReference}`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 border-2 border-emerald-300/70 text-white text-xs font-bold"
            >
              Share via WhatsApp
            </a>
          </div>
        </div>
      )}

      {/* Booking & Payment Modal */}
      {bookingRoom && (
        <div className="no-print fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBookingAndPay}
            className="w-full max-w-md rounded-2xl bg-[#0b1224] border-2 border-cyan-400/70 p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">Book Hostel &amp; Pay</h3>
                <p className="text-xs text-cyan-300">
                  {bookingRoom.hostelName} · Room {bookingRoom.roomNumber} ({bookingRoom.availableBeds} beds left)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingRoom(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between">
              <span className="text-xs text-slate-400">Hostel Term Fee</span>
              <span className="text-lg font-extrabold text-emerald-300">{formatMoney(bookingRoom.feePerTerm)}</span>
            </div>

            {isOosManager && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Student Full Name"
                  value={adminStudentName}
                  onChange={(e) => setAdminStudentName(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <input
                  placeholder="Student Admission No."
                  value={adminStudentId}
                  onChange={(e) => setAdminStudentId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
            )}

            <input
              required
              placeholder="Academic Term"
              value={termLabel}
              onChange={(e) => setTermLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as any)}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Debit / Credit Card</option>
              <option value="Mobile Money">Mobile Money</option>
              <option value="Cash">Cash at Bursary</option>
            </select>
            <input
              placeholder="Payment Reference / Teller No. (optional)"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />

            <button
              type="submit"
              disabled={bookingSubmitting}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-300/70 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {bookingSubmitting ? 'Processing...' : `Confirm Booking & Issue Receipt (${formatMoney(bookingRoom.feePerTerm)})`}
            </button>
          </form>
        </div>
      )}

      <div className={`no-print grid grid-cols-1 ${isOosManager ? 'lg:grid-cols-3' : ''} gap-4`}>
        {isOosManager && (
          <form onSubmit={handleAddRoom} className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" /> Add Hostel Room
            </h3>
            <input
              required
              placeholder="Hostel / Block Name (e.g. Amina Hall)"
              value={hostelName}
              onChange={(e) => setHostelName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Room No. (e.g. A-101)"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Mixed">Mixed</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                placeholder="Bed Capacity"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <input
                required
                type="number"
                min={1}
                placeholder="Fee per Term"
                value={feePerTerm}
                onChange={(e) => setFeePerTerm(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
            <input
              placeholder="Amenities"
              value={amenities}
              onChange={(e) => setAmenities(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer"
            >
              Create Hostel Room
            </button>
          </form>
        )}

        <div className={`${isOosManager ? 'lg:col-span-2' : ''} m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3`}>
          <h3 className="text-sm font-bold text-white">Available Hostel Rooms ({rooms.length})</h3>
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading hostel rooms...</div>
          ) : rooms.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {isOosManager
                ? 'No hostel rooms created yet. Use the form to add boarding rooms.'
                : 'No hostel rooms are currently published by the School Operations Officer.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {rooms.map((r) => (
                <div key={r.id} className="rounded-xl bg-slate-950/75 border border-slate-700/80 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{r.hostelName}</div>
                      <div className="text-xs text-cyan-300">Room {r.roomNumber} · {r.gender}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-extrabold text-emerald-300">{formatMoney(r.feePerTerm)}</div>
                      <div className="text-[10px] text-slate-400">per term</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400">{r.amenities}</div>
                  <div className="flex items-center justify-between pt-1">
                    <span className={`text-xs font-semibold ${r.availableBeds > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {r.availableBeds} / {r.capacity} beds available
                    </span>
                    <div className="flex items-center gap-1.5">
                      {r.availableBeds > 0 && (
                        <button
                          type="button"
                          onClick={() => setBookingRoom(r)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 border-2 border-emerald-300/70 text-white text-xs font-bold cursor-pointer"
                        >
                          Book &amp; Pay
                        </button>
                      )}
                      {isOosManager && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(r.id)}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 border border-slate-700 text-rose-300 cursor-pointer"
                          title="Delete room"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bookings & Receipts Table */}
      <div className="no-print m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Receipt className="w-4 h-4 text-emerald-400" />
          {isOosManager ? `All Hostel Bookings & Receipts (${bookings.length})` : `My Bookings & Receipts (${bookings.length})`}
        </h3>
        {bookings.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">No hostel bookings recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Receipt</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Hostel / Room</th>
                  <th className="py-2 pr-3 text-right">Amount Paid</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-cyan-300 whitespace-nowrap">{b.receiptNumber}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-white">{b.studentName}</div>
                      <div className="text-[11px] text-slate-400">{b.studentId}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200">
                      {b.hostelName} Room {b.roomNumber} ({b.bedNumber})
                      <div className="text-[11px] text-slate-400">{b.termLabel}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-bold text-emerald-300 whitespace-nowrap">
                      {formatMoney(b.amountPaid)}
                    </td>
                    <td className="py-2.5 pr-3 capitalize">
                      <span className={b.bookingStatus === 'confirmed' ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
                        {b.bookingStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(b)}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-300/70 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Receipt className="w-3 h-3" /> Receipt
                        </button>
                        {b.bookingStatus === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(b.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-rose-950 border border-rose-500/40 text-rose-300 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
