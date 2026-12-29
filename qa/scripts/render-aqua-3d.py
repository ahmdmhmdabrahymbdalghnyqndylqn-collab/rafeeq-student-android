"""Render original physical 3D assets to review before adoption.
Run with blender -b -t 4 --python qa/scripts/render-aqua-3d.py -- OUTPUT.
No production code, account or network access is involved.
"""
import bpy, math, os, sys
from mathutils import Vector, Quaternion
from math import sin,cos,pi
out=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else '/tmp/aqua-3d'
os.makedirs(out,exist_ok=True)
def srgb(x):
    return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def mat(name,hex,metal=.0,rough=.24,coat=.2):
    color=tuple(srgb(int(hex[i:i+2],16)/255) for i in (0,2,4))
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value=(*color,1)
    n.inputs['Metallic'].default_value=metal
    n.inputs['Roughness'].default_value=rough
    c=n.inputs.get('Coat Weight') or n.inputs.get('Clearcoat')
    if c is not None:c.default_value=coat
    return m
def finish(o,m,bevel=0,smooth=True):
    if m:o.data.materials.append(m)
    if bevel:
        mod=o.modifiers.new('Soft machined edges','BEVEL');mod.width=bevel;mod.segments=4
        if hasattr(o.data,'use_auto_smooth'):o.data.use_auto_smooth=True
        mod=o.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL')
    if smooth and hasattr(o.data,'polygons'):
        for p in o.data.polygons:p.use_smooth=True
    return o
def box(name,loc,dim,m,r=.06,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot);o=bpy.context.object;o.name=name;o.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,m,r)
def cyl(name,loc,r,depth,m,r2=None,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cone_add(vertices=64,radius1=r,radius2=r if r2 is None else r2,depth=depth,location=loc,rotation=rot)
    return finish(bpy.context.object,m,min(.035,depth*.15,r*.1))
def sphere(name,loc,scale,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24,location=loc,rotation=rot)
    o=bpy.context.object;o.name=name;o.scale=scale;return finish(o,m)
def torus(loc,major,minor,m,rot=(0,0,0),scale=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=major,minor_radius=minor,major_segments=64,minor_segments=16,location=loc,rotation=rot)
    o=bpy.context.object
    if scale:o.scale=scale
    return finish(o,m)
def curve(name,pts,thick,m,poly=False):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=thick;c.bevel_resolution=4
    if poly:
        s=c.splines.new('POLY');s.points.add(len(pts)-1)
        for p,v in zip(s.points,pts):p.co=(*v,1)
    else:
        s=c.splines.new('BEZIER');s.bezier_points.add(len(pts)-1)
        for p,v in zip(s.bezier_points,pts):p.co=v;p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
def mesh(name,verts,faces,m,bevel=.015):
    data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update()
    o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);return finish(o,m,bevel)
def surface(name,profile,m):
    verts=[];faces=[];N=96
    for r,z in profile:
        verts.extend((r*cos(2*pi*i/N),r*sin(2*pi*i/N),z) for i in range(N))
    for j in range(len(profile)-1):
        for i in range(N):faces.append((j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i))
    return mesh(name,verts,faces,m,0)
def leaf(side,x,z,angle):
    # Curved, tapered leaf mesh, with sculpted midrib and leaf-shaped surface.
    verts=[];rows=15;cols=11
    for i in range(rows):
        t=i/(rows-1);w=.102*(sin(pi*t)**.92)
        for j in range(cols):
            u=2*j/(cols-1)-1
            xx=u*w;zz=.47*t;yy=-.07*sin(pi*t)*(1-u*u)+.065*t*t
            xx2=xx*cos(angle)+zz*sin(angle);zz2=-xx*sin(angle)+zz*cos(angle)
            verts.append((x+side*xx2,-.01+yy,z+zz2))
    faces=[(i*cols+j,i*cols+j+1,(i+1)*cols+j+1,(i+1)*cols+j) for i in range(rows-1) for j in range(cols-1)]
    o=mesh('laurel leaf',verts,faces,leaf_green,0)
    sol=o.modifiers.new('Leaf thickness','SOLIDIFY');sol.thickness=.014
    curve('vein',[(x+side*.47*t*sin(angle),-.045+.065*t*t,z+.47*t*cos(angle)) for t in (0,.25,.5,.75,1)],.006,leaf_vein)
def laurels(z0=.1):
    for side in (-1,1):
        curve('laurel stem',[(side*.74,.03,z0),(side*1.26,.05,z0+.48),(side*1.53,.04,z0+1.08),(side*1.56,.02,z0+1.7)],.025,leaf_green)
        for i in range(5):
            t=i/4;x=side*(1.08+.50*t);z=z0+.28+1.35*t
            leaf(side,x,z,.93-.52*t)
            if i<4:leaf(side,x,z+.19,-.95+.40*t)
def cap(z,x=0,scale=1):
    cyl('graduation cap crown',(x,0,z+.26*scale),.61*scale,.49*scale,navy,r2=.74*scale)
    box('graduation mortarboard',(x,0,z+.54*scale),(1.95*scale,1.57*scale,.085*scale),navy,.055*scale,(0,0,.49))
    sphere('tassel stud',(x,0,z+.61*scale),(.065*scale,.065*scale,.03*scale),teal)
    curve('braided tassel cord',[(x,0,z+.62*scale),(x+.40*scale,-.40*scale,z+.63*scale),(x+.75*scale,-.60*scale,z+.61*scale),(x+.75*scale,-.64*scale,z+.15*scale)],.029*scale,teal)
    cyl('tassel knot',(x+.75*scale,-.64*scale,z+.14*scale),.065*scale,.07*scale,gold)
    for j in range(12):
        a=j*pi/6;rr=.052*scale
        curve('silk strand',[(x+.75*scale+rr*cos(a)*.4,-.64*scale+rr*sin(a)*.4,z+.11*scale),(x+.75*scale+rr*cos(a),-.64*scale+rr*sin(a),z-.16*scale)],.012*scale,teal)
def closed_book(z,w,depth,color,angle=0):
    # Actual stacked layers and binding, rotated together about book center.
    objs_before=set(bpy.context.scene.objects)
    box('text block',(0,0,z+.19),(w-.12,depth-.13,.30),paper,.055)
    box('front cover',(0,0,z+.36),(w,depth,.075),color,.045)
    box('back cover',(0,0,z+.015),(w,depth,.075),color,.045)
    box('leather spine',(-w/2+.04,0,z+.19),(.27,depth,.36),color,.095)
    for i in range(8):
        zz=z+.075+i*.033
        box('page edges',(0,-depth/2+.052,zz),(w-.22,.012,.005),page_line,.001)
        box('fore-edge',(w/2-.052,0,zz),(.012,depth-.17,.005),page_line,.001)
    for x in [-w/2+.21,-w/2+.33]:
        box('embossed binding band',(x,0,z+.402),(.027,depth-.04,.009),gold,.005)
    if angle:
        from mathutils import Matrix
        rot=Matrix.Rotation(angle,4,'Z')
        for o in set(bpy.context.scene.objects)-objs_before:o.matrix_world=rot@o.matrix_world
def hero():
    cyl('polished plinth',(0,0,.04),1.43,.16,teal)
    torus((0,0,.115),1.37,.032,highlight)
    torus((0,0,-.015),1.37,.019,highlight)
    laurels(.08)
    closed_book(.16,2.42,1.45,navy,-.045)
    closed_book(.57,2.23,1.36,teal,.035)
    cap(.94,scale=1.08)
def trophy(decor=True):
    if decor:laurels(.05)
    cyl('black base',(0,0,.09),.61,.18,navy)
    cyl('base accent',(0,0,.21),.50,.07,gold)
    cyl('stem',(0,0,.47),.18,.5,teal,r2=.10)
    surface('trophy cup',[(.09,.67),(.26,.71),(.44,.89),(.58,1.13),(.65,1.58),(.69,1.71),(.62,1.71),(.57,1.56),(.51,1.16),(.34,.89),(.09,.74)],teal)
    torus((0,0,1.71),.655,.034,highlight)
    for side in (-1,1):
        curve('golden handles',[(side*.60,0,1.57),(side*.88,0,1.58),(side*.95,0,1.35),(side*.76,0,1.02),(side*.43,0,.92)],.065,gold)
def robot():
    sphere('small pedestal body',(0,.035,.28),(.50,.40,.24),porcelain)
    sphere('porcelain robot shell',(0,0,.85),(.88,.66,.62),porcelain)
    sphere('rounded optical visor',(0,-.51,.94),(.75,.30,.36),navy)
    for x in (-.31,.31):
        sphere('cyan illuminated eye',(x,-.776,.96),(.135,.042,.148),eye)
        sphere('eye glint',(x-.035,-.814,1.01),(.036,.012,.039),highlight)
        cyl('ear capsule',(x*2.58,0,.84),.24,.17,teal,rot=(0,pi/2,0))
    cap(1.38,scale=.91)
def clipboard():
    box('rounded teal clipboard',(0,.08,1.04),(1.42,.19,1.92),teal,.11)
    box('paper sheet',(0,-.047,1.02),(1.22,.06,1.68),paper,.047)
    box('metal clip',(0,-.16,1.94),(.59,.16,.26),teal,.075)
    box('clip hinge',(0,-.12,2.07),(.25,.16,.11),navy,.035)
    for z in (.60,1.04,1.48):
        curve('check mark',[(-.49,-.09,z),(-.36,-.09,z-.11),(-.15,-.09,z+.15)],.034,teal,True)
        box('text line',(.24,-.09,z+.06),(.51,.024,.044),page_line,.016)
        box('text line',(.19,-.09,z-.07),(.40,.024,.032),page_line,.012)
    curve('pen shaft',[(.87,-.27,.26),(1.07,-.18,1.61)],.066,teal,True)
    curve('pen clip',[(1.08,-.22,1.60),(1.12,-.25,1.37)],.025,gold,True)
def calendar():
    # Triangular stand and slanted bound pages.
    w=1.65
    mesh('desk calendar stand',[(-w/2,-.53,.05),(w/2,-.53,.05),(w/2,.53,.05),(-w/2,.53,.05),(-w/2,.22,1.65),(w/2,.22,1.65)],[(0,1,2,3),(0,4,5,1),(3,2,5,4),(0,3,4),(1,5,2)],teal,.055)
    a=math.atan2(.75,1.6)
    def pos(x,t,off=.03):
        return (x,-.53+.75*t-off,.05+1.6*t)
    box('calendar face',pos(0,.50,.105),(1.53,.08,1.69),paper,.06,(-a,0,0))
    box('calendar header',pos(0,.90,.165),(1.52,.09,.30),teal,.04,(-a,0,0))
    for x in (-.56,-.19,.19,.56):
        torus(pos(x,.97,.025),.16,.035,navy,rot=(0,pi/2,0))
    for row in range(4):
        for col in range(5):
            box('calendar day',pos(-.54+col*.27,.19+row*.145,.175),(.13,.026,.10),teal if (col,row)==(2,2) else page_line,.018,(-a,0,0))
def graph():
    box('polished graph plinth',(0,0,.05),(2.4,.78,.13),teal,.07)
    for x,h in zip((-.86,-.29,.29,.86),(.45,.76,1.08,1.48)):
        box('polished bar',(x,0,.13+h/2),(.42,.56,h),teal,.065)
    curve('rising arrow',[(-1.15,-.08,.92),(-.60,-.08,1.13),(0,-.08,1.39),(.65,-.08,1.73),(1.05,-.08,2.04)],.077,teal)
    mesh('arrow tip',[(.77,-.18,2.01),(1.28,-.18,2.25),(1.17,-.18,1.71),(.77,.03,2.01),(1.28,.03,2.25),(1.17,.03,1.71)],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)],teal,.035)
def opened_book():
    for side in (-1,1):
        # Each leaf is curved, with a bevel and actual fine layered page edges.
        verts=[];faces=[];N=19
        for i in range(N):
            t=i/(N-1)
            for y in (-.82,.82):
                z=.28+.23*sin(pi*t)+.16*t
                verts.append((side*1.05*t,y,z))
        for i in range(N-1):faces.append((2*i,2*i+1,2*i+3,2*i+2))
        o=mesh('curved page block',verts,faces,paper,0)
        mod=o.modifiers.new('Page block thickness','SOLIDIFY');mod.thickness=.16
        mod=o.modifiers.new('Soft page edges','BEVEL');mod.width=.018;mod.segments=3
        box('leather book cover',(side*.52,0,.14),(1.09,1.80,.12),teal,.055,rot=(0,-side*.09,0))
        for y in [-.66,-.50,-.34,-.18,-.02,.14,.30,.46,.62]:
            curve('printed lines',[(side*t*1.05,y,.309+.23*sin(pi*t)+.16*t) for t in (.16,.30,.50,.72,.88)],.013,page_line)
    curve('book spine',[(0,-.89,.20),(0,0,.21),(0,.89,.20)],.095,teal)
def clock():
    cyl('metallic clock',(0,0,1.00),.91,.20,teal,rot=(pi/2,0,0))
    cyl('white dial',(0,-.115,1.00),.78,.025,paper,rot=(pi/2,0,0))
    torus((0,-.135,1.00),.83,.038,highlight,rot=(pi/2,0,0))
    for i in range(12):
        a=i*pi/6
        curve('hour markers',[(.65*sin(a),-.147,1+.65*cos(a)),(.72*sin(a),-.147,1+.72*cos(a))],.022,teal,True)
    curve('clock hands',[(0,-.16,1.56),(0,-.16,1),(.43,-.16,.79)],.045,navy,True)
def flame():
    # Lathed sculpted flame profile, tapered and offset at the top.
    o=surface('teal flame',[(.02,.08),(.36,.13),(.56,.45),(.52,.76),(.30,1.05),(.19,1.35),(.05,1.75),(.005,1.95)],teal)
    for v in o.data.vertices:
        t=v.co.z/1.95;v.co.x+=.24*t*t*sin(t*5);v.co.y*=.72
    o=surface('bright inner flame',[(.03,.09),(.23,.18),(.29,.42),(.20,.71),(.05,1.1),(.005,1.25)],highlight)
    o.location.y=-.20
def lighting(target,scale,hero_mode=False):
    s=bpy.context.scene
    s.render.engine='CYCLES';s.cycles.samples=128;s.cycles.use_denoising=False
    s.render.resolution_x=720 if hero_mode else 512;s.render.resolution_y=s.render.resolution_x;s.render.resolution_percentage=100
    s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
    s.world.color=(.22,.22,.22);s.view_settings.view_transform='Standard';s.view_settings.exposure=-.50
    def area(name,loc,energy,size,color):
        d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.shape='DISK';d.size=size;d.color=color
        o=bpy.data.objects.new(name,d);s.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    area('large softbox',(-3.8,-4.5,6),610,3.8,(.98,1,1))
    area('rim softbox',(3,2.6,4.8),720,2.4,(.42,1,.94))
    area('front fill',(3,-4,3.1),320,4,(1,.97,.93))
    area('top strip',(-1,1,6),500,1.8,(.80,.96,1))
    area('white edge strip',(-3,2,2.8),300,1.2,(.95,1,1))
    d=bpy.data.cameras.new('Camera');c=bpy.data.objects.new('Camera',d);s.collection.objects.link(c)
    c.location=Vector(target)+Vector((-1.75,-7.7,3.6) if hero_mode else (-1.25,-7,3.6));c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler()
    d.type='ORTHO';d.ortho_scale=scale*1.22;s.camera=c
for name,fn,target,scale in [('hero',hero,(0,0,1.0),3.75),('teacher',robot,(0,0,1.08),2.9),('competition',lambda:trophy(True),(0,0,1.08),4.1),('tasks',clipboard,(0,0,1.06),2.8),('planner',calendar,(0,0,.82),2.75),('stats',graph,(0,0,1.07),3.0),('library',opened_book,(0,0,.36),2.8),('trophy',lambda:trophy(False),(0,0,.95),2.4),('clock',clock,(0,0,1),2.25),('flame',flame,(0,0,.96),2.5)]:
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    teal=mat('Polished turquoise','00D8CE',.28,.16,.65)
    navy=mat('Satin black navy','101E2C',.27,.20,.58)
    highlight=mat('Bright turquoise edge','69FFF0',.20,.14,.58)
    h=highlight.node_tree.nodes.get('Principled BSDF')
    h_em=h.inputs.get('Emission Color') or h.inputs.get('Emission')
    if h_em is not None:h_em.default_value=(.005,.5,.42,1)
    if h.inputs.get('Emission Strength'):h.inputs['Emission Strength'].default_value=.22
    paper=mat('Ivory white paper','D7E0D9',.0,.74,.0)
    leaf_green=mat('Sculpted jade laurel','008E81',.18,.32,.24)
    leaf_vein=mat('Soft leaf midrib','40C7B2',.08,.42,.1)
    page_line=mat('Visible page detail','698D89',.03,.55,.0)
    porcelain=mat('Glazed silver porcelain','F4FAFB',.10,.15,.55)
    gold=mat('Rich polished gold','E9AA29',.64,.16,.48)
    eye=mat('Illuminated teal glass','00DCCF',.15,.19,.4)
    n=eye.node_tree.nodes.get('Principled BSDF')
    em=n.inputs.get('Emission Color') or n.inputs.get('Emission')
    if em is not None:em.default_value=(.005,.56,.50,1)
    if n.inputs.get('Emission Strength'):n.inputs['Emission Strength'].default_value=2.1
    fn();lighting(target,scale,name=='hero')
    bpy.context.scene.render.filepath=os.path.join(out,name+'.png')
    bpy.ops.render.render(write_still=True)
