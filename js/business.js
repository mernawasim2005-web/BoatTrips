/* The official details of the business, in one place.

   FILL THESE IN. Egyptian consumer law (Law 181 of 2018, articles 5 and 37) says a
   website that takes bookings must show them. Anything left empty is not shown, and
   everything filled in appears on the Contact page and on all four legal pages. */
(function () {
    "use strict";
    var BUSINESS = {
        legalName: "",          // registered name of the company or owner
        address: "",            // full street address
        email: "",              // public email (not the one used for the dashboard login)
        commercialRegister: "", // commercial registration number
        taxCard: "",            // tax registration number
        tourismLicence: ""      // tourism or marine activity licence number
    };

    var LABELS = {
        en: { legalName: "Registered name", address: "Address", email: "Email", commercialRegister: "Commercial register", taxCard: "Tax registration", tourismLicence: "Licence" },
        ar: { legalName: "الاسم المسجل", address: "العنوان", email: "البريد الإلكتروني", commercialRegister: "السجل التجاري", taxCard: "التسجيل الضريبي", tourismLicence: "الترخيص" }
    };

    document.querySelectorAll("[data-business]").forEach(function (list) {
        var labels = LABELS[list.dataset.business] || LABELS.en;
        Object.keys(BUSINESS).forEach(function (key) {
            if (!BUSINESS[key]) return;
            var row = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
            dt.textContent = labels[key];
            dd.textContent = BUSINESS[key];
            row.append(dt, dd);
            list.append(row);
        });
    });

    var missing = Object.keys(BUSINESS).filter(function (key) { return !BUSINESS[key]; });
    if (missing.length) console.warn("js/business.js still needs: " + missing.join(", "));
})();
