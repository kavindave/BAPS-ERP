# # Copyright (c) 2025, rushabh@gmail.com and contributors
# # For license information, please see license.txt
# # Copyright…

import frappe
from frappe.model.document import Document


class DirectPolishStone(Document):
    pass
#     def before_save(self):
#         if not self.order_id:
#             last_order = frappe.db.sql("""
#                 SELECT order_id
#                 FROM `tabDirect Polish Stone`
#                 WHERE order_id LIKE 'ORDNO-%'
#                 ORDER BY CAST(SUBSTRING(order_id, 7) AS UNSIGNED) DESC
#                 LIMIT 1
#             """, as_dict=True)

#             last_num = int(last_order[0]["order_id"].split("-")[1]) if last_order else 0
#             next_id = f"ORDNO-{last_num + 1:04d}"
#             self.order_id = next_id

#     def after_insert(self):
#         if self.order_id:
#             self.db_set("order_id", self.order_id)

#     def after_save(self):
#         if self.order_id:
#             frappe.db.set_value(self.doctype, self.name, "order_id", self.order_id)


# @frappe.whitelist()
# def place_order_and_sync(order_docname):
#     doc = frappe.get_doc("Direct Polish Stone", order_docname)

#     if not doc.order_id:
#         frappe.throw("Order ID missing. Please save first.")

#     if not doc.baps_project:
#         frappe.throw("BAPS Project required.")

#     existing = frappe.db.get_value(
#         "Size List Creation",
#         {"baps_project": doc.baps_project},
#         "name"
#     )

#     if existing:
#         frappe.db.set_value("Size List Creation", existing, "order_id", doc.order_id)
#         msg = f"Order synced to Size List Creation ({existing})"
#     else:
#         new_doc = frappe.new_doc("Size List Creation")
#         new_doc.baps_project = doc.baps_project
#         new_doc.order_id = doc.order_id
#         new_doc.prep_date = frappe.utils.nowdate()
#         new_doc.insert(ignore_permissions=True)
#         msg = "New Size List Creation created."

#     doc.status = "Order Placed"
#     doc.save(ignore_permissions=True)

#     frappe.db.commit()
#     frappe.msgprint(f"Order {doc.order_id} placed successfully.")
#     return msg


# @frappe.whitelist()
# def clear_order_id_in_size_list(order_id):
#     frappe.db.sql("""
#         UPDATE `tabSize List Creation`
#         SET order_id = NULL
#         WHERE order_id = %s
#     """, (order_id,))

#     doc_name = frappe.db.get_value("Direct Polish Stone", {"order_id": order_id}, "name")

#     if doc_name:
#         doc = frappe.get_doc("Direct Polish Stone", doc_name)
#         doc.status = "Cancelled"
#         doc.save(ignore_permissions=True)

#     frappe.db.commit()
#     frappe.msgprint(f"Order {order_id} cancelled.")


# # =========================================================
# # 6️⃣ GET POLISHING REQUIRED STONES (MAIN CHANGE)
# # =========================================================
# @frappe.whitelist()
# def get_polish_required_stones(baps_project=None):
#     if not baps_project:
#         return []

#     stones = frappe.db.sql("""
#         SELECT
#     item.name AS stone_detail_id,
#     item.stone_code,
#     item.stone_name,
#     item.l1, item.l2,
#     item.b1, item.b2,
#     item.h1, item.h2,
#     item.volume AS size_list_volume,
#     parent.main_part,
#     parent.sub_part
# FROM `tabSize List Creation Item` item
# JOIN `tabSize List Creation` parent
#     ON item.parent = parent.name
# WHERE parent.docstatus IN (0,1)
#     AND parent.baps_project = %s
#     AND parent.polishing = 1     -- 🔥 Only polishing required stones
# ORDER BY item.stone_code ASC

#     """, (baps_project,), as_dict=True)

#     for s in stones:
#         if not s.get("size_list_volume"):
#             l = ((s.l1 or 0) + (s.l2 or 0)) / 2
#             b = ((s.b1 or 0) + (s.b2 or 0)) / 2
#             h = ((s.h1 or 0) + (s.h2 or 0)) / 2
#             s["volume"] = round((l * b * h) / 1728, 3)
#         else:
#             s["volume"] = s["size_list_volume"]

#     return stones
