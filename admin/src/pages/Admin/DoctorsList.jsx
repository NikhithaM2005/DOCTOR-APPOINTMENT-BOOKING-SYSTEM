import React, { useContext, useEffect } from 'react';
import { AdminContext } from '../../context/AdminContext';

const DoctorsList = () => {
  const { doctors, aToken, getAllDoctors,changeAvailability } = useContext(AdminContext);

  useEffect(() => {
    if (aToken) {
      getAllDoctors();
    }
  }, [aToken]);

  return (
    <div className="p-6">
      {/* Main Heading */}
      <h1 className="text-2xl font-bold mb-6">All Doctors</h1>

      {/* Grid layout with 5 cards per row */}
      <div className="grid grid-cols-5 gap-6">
        {doctors.map((item, index) => (
          <div 
            key={index}
            className="group bg-white shadow border border-indigo-200 rounded-xl p-4 flex flex-col items-center h-[340px] transition-colors duration-300"
          >
            {/* Doctor Image with Hover Effect */}
            <img
              src={item.image}
              alt={item.name}
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = '/default-doctor.png';
              }}
              className="w-52 h-36 object-cover rounded-md border bg-indigo-100 group-hover:bg-blue-500 transition-colors duration-300"
            />

            {/* Doctor Info */}
            <div className="mt-4 text-center">
              <h2 className="text-lg font-semibold">{item.name}</h2>
              <p className="text-gray-600">{item.specialization || 'General Physician'}</p>
              <div className="flex items-center justify-center gap-2 mt-2">
                <input onChange={()=>changeAvailability(item._id)} type="checkbox" checked={item.available} readOnly />
                <p className="text-sm">Available</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DoctorsList;
