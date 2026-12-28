import { collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { GENERATED_IMAGES } from '../types';

export async function seedStarterWorkspace(uid: string): Promise<void> {
  try {
    const batch = writeBatch(db);

    const starterTemplates = [
      {
        name: 'Wool and Care',
        metaName: 'wool_and_care',
        category: 'MARKETING',
        language: 'en_US',
        description: 'Seasonal garment care guide for customers who purchased natural wool knitwear.',
        headerType: 'IMAGE',
        headerText: '',
        headerMediaUrl: GENERATED_IMAGES.woolCare,
        headerMediaName: 'wool-care-guide.jpg',
        bodyText:
          'Hello {{1}},\n\nThank you for choosing *{{2}}* this season. Keep your natural merino knitwear looking new by gently brushing after wear, airing between uses, and hand-washing cool with wool detergent.\n\nNeed tailored care advice for your order? Tap below to reach our atelier.',
        footerText: 'Reply STOP anytime to unsubscribe',
        buttons: [
          { type: 'PHONE_NUMBER', text: 'Call Now', phoneNumber: '+919876543210' },
          { type: 'URL', text: 'Care Guide', url: 'https://example.com/wool-care' },
          { type: 'QUICK_REPLY', text: 'Speak to Stylist' },
        ],
        variableSamples: ['Aarav', 'Merino Crewneck'],
        status: 'approved',
        metaTemplateId: '',
        rejectionReason: '',
      },
      {
        name: 'Special Offer',
        metaName: 'special_offer',
        category: 'MARKETING',
        language: 'en_US',
        description: 'Member-exclusive seasonal savings campaign with redemption code and direct store link.',
        headerType: 'IMAGE',
        headerText: '',
        headerMediaUrl: GENERATED_IMAGES.specialOffer,
        headerMediaName: 'special-offer-boxes.jpg',
        bodyText:
          'Hi {{1}}, your exclusive *{{2}}% member privilege* is now open through Sunday.\n\nUse code *{{3}}* at checkout on our curated gift sets and signature staples. Complimentary express shipping is included.',
        footerText: 'Terms apply · Unsubscribe with STOP',
        buttons: [
          { type: 'URL', text: 'Visit Our Website', url: 'https://example.com/offers' },
          { type: 'QUICK_REPLY', text: 'Send My Code' },
        ],
        variableSamples: ['Priya', '20', 'STUDIO20'],
        status: 'approved',
        metaTemplateId: '',
        rejectionReason: '',
      },
      {
        name: 'New Collection',
        metaName: 'new_collection',
        category: 'MARKETING',
        language: 'en_US',
        description: 'Editorial announcement introducing the upcoming outerwear and knitwear drop.',
        headerType: 'IMAGE',
        headerText: '',
        headerMediaUrl: GENERATED_IMAGES.newCollection,
        headerMediaName: 'autumn-collection.jpg',
        bodyText:
          'Hello {{1}},\n\nOur *{{2}}* collection has arrived in limited numbers. Explore tailored navy outerwear, brushed wool separates, and breathable everyday layers crafted for longevity.',
        footerText: 'WhatsApp Marketing Studio',
        buttons: [
          { type: 'URL', text: 'Shop Collection', url: 'https://example.com/new-arrivals' },
          { type: 'PHONE_NUMBER', text: 'Book Fitting', phoneNumber: '+919876543210' },
        ],
        variableSamples: ['Rohan', 'Autumn Reserve'],
        status: 'pending',
        metaTemplateId: '',
        rejectionReason: '',
      },
      {
        name: 'Welcome Message',
        metaName: 'welcome_message',
        category: 'UTILITY',
        language: 'en_US',
        description: 'Post-opt-in greeting confirming WhatsApp notifications and customer support access.',
        headerType: 'IMAGE',
        headerText: '',
        headerMediaUrl: GENERATED_IMAGES.welcomeStudio,
        headerMediaName: 'welcome-studio.jpg',
        bodyText:
          'Welcome aboard, {{1}}!\n\nYou are now subscribed to receive order updates, care reminders, and early previews from *{{2}}* right here on WhatsApp.\n\nIf you ever need assistance, simply reply to this message.',
        footerText: 'Manage preferences anytime',
        buttons: [
          { type: 'URL', text: 'Visit Our Website', url: 'https://example.com' },
          { type: 'QUICK_REPLY', text: 'Track Order' },
        ],
        variableSamples: ['Meera', 'North Atelier'],
        status: 'approved',
        metaTemplateId: '',
        rejectionReason: '',
      },
    ];

    for (const tpl of starterTemplates) {
      const ref = doc(collection(db, 'templates'));
      batch.set(ref, {
        ownerId: uid,
        ...tpl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const starterContacts = [
      {
        name: 'Aarav Mehta',
        phone: '+919876543210',
        email: 'aarav.mehta@example.com',
        tags: ['VIP', 'Knitwear'],
        optInStatus: 'opted_in',
        optInSource: 'Checkout Form',
        notes: 'Prefers morning campaign updates.',
      },
      {
        name: 'Priya Sharma',
        phone: '+919876543211',
        email: 'priya.sharma@example.com',
        tags: ['Repeat Buyer', 'Offers'],
        optInStatus: 'opted_in',
        optInSource: 'Website Widget',
        notes: 'Redeemed seasonal offer last quarter.',
      },
      {
        name: 'Rohan Kulkarni',
        phone: '+919876543212',
        email: 'rohan.k@example.com',
        tags: ['New Lead'],
        optInStatus: 'opted_in',
        optInSource: 'In-Store QR',
        notes: 'Interested in autumn coats.',
      },
      {
        name: 'Meera Nair',
        phone: '+919876543213',
        email: 'meera.nair@example.com',
        tags: ['VIP'],
        optInStatus: 'opted_in',
        optInSource: 'Checkout Form',
        notes: '',
      },
      {
        name: 'Kabir Patel',
        phone: '+919876543214',
        email: 'kabir.p@example.com',
        tags: ['Newsletter'],
        optInStatus: 'opted_out',
        optInSource: 'Reply STOP',
        notes: 'Do not include in marketing sends.',
      },
    ];

    for (const c of starterContacts) {
      const ref = doc(collection(db, 'contacts'));
      batch.set(ref, {
        ownerId: uid,
        ...c,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'templates/contacts seed');
  }
}
